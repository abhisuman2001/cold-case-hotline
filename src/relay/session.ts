import { boardKeys, hub } from "../board/hub";
import { config } from "../config";
import { GameEngine } from "../game/engine";
import type { ToolEffect } from "../game/tools";
import { buildTools } from "../game/tools";
import type { CaseFile } from "../game/types";
import { Director } from "../llm/director";
import { buildCallContext, buildSystemPrompt } from "../llm/prompt";
import { store, type DetectiveProfile } from "../store/store";
import type { InboundMessage, OutboundMessage } from "./protocol";
import { SpeechFilter } from "./speech-filter";

export interface RelaySink {
  send(msg: OutboundMessage): void;
  close(): void;
}

export interface SessionInit {
  caseFile: CaseFile;
  profile: DetectiveProfile;
  greeting: string;
  boardId?: string;
}

/** Roughly how long TTS takes to say `chars` characters. */
const speechMs = (chars: number) => Math.round((chars / 14) * 1000);
const SILENCE_GRACE_MS = 9_000;
const WRAP_UP_LEAD_MS = 45_000;

const FALLBACK_LINES = [
  "Sorry, the line's crackling. Say that again?",
  "You cut out there for a second. One more time?",
];

// System prompt + tools are built once per case and reused byte-for-byte (prompt caching).
const caseCache = new Map<string, { system: string; tools: ReturnType<typeof buildTools> }>();
function casePrompt(cf: CaseFile) {
  let c = caseCache.get(cf.id);
  if (!c) {
    c = { system: buildSystemPrompt(cf), tools: buildTools(cf) };
    caseCache.set(cf.id, c);
  }
  return c;
}

export const activeSessions = new Set<CallSession>();

export class CallSession {
  readonly engine: GameEngine;
  private readonly director: Director;
  private readonly filter = new SpeechFilter();
  private readonly keys: string[];

  private turn: Promise<void> = Promise.resolve();
  private turnRunning = false;
  private interruptedHeard: string | null = null;
  private charsThisTurn = 0;
  private line: { id: number; speaker: string } | null = null;
  private nextLineId = 1;
  private silenceTimer: NodeJS.Timeout | null = null;
  private silenceCount = 0;
  private timers: NodeJS.Timeout[] = [];
  private ended = false;
  private started = false;

  constructor(
    private readonly out: RelaySink,
    private readonly init: SessionInit,
  ) {
    const cf = init.caseFile;
    this.engine = new GameEngine(cf, init.profile, () => store.save());
    const { system, tools } = casePrompt(cf);
    this.director = new Director(this.engine, system, tools, buildCallContext(cf, init.profile, init.greeting), init.greeting);
    this.keys = boardKeys(init.profile.caseCode, init.boardId);
    activeSessions.add(this);
  }

  handle(msg: InboundMessage): void {
    if (this.ended) return;
    switch (msg.type) {
      case "setup":
        log(`setup call=${msg.callSid} direction=${msg.direction ?? "?"}`);
        this.start();
        break;
      case "prompt":
        if (msg.last === false) return; // partial transcripts are not enabled; ignore defensively
        this.onCallerSpeech(msg.voicePrompt);
        break;
      case "interrupt":
        this.onInterrupt(msg.utteranceUntilInterrupt);
        break;
      case "dtmf":
        if (msg.digit === "0") this.runTurn("(The caller pressed 0 on the keypad: transfer them back to the archivist.)", true);
        if (msg.digit === "9") this.runTurn("(The caller pressed 9 on the keypad: they want a hint. Get them to the archivist for one.)", true);
        break;
      case "error":
        log(`relay error: ${msg.description}`);
        break;
      case "info":
        break;
    }
  }

  /** Twilio has already spoken the welcome greeting (TwiML welcomeGreeting) in the archivist's voice. */
  private start(): void {
    if (this.started) return;
    this.started = true;
    hub.resetHistory(this.keys);
    hub.publish(this.keys, { type: "call", status: "live" });
    this.publishState();
    this.newLine(this.engine.activeSpeaker, this.init.greeting);
    this.line = null;
    this.charsThisTurn = this.init.greeting.length;
    this.armSilenceTimer();

    const max = config.limits.maxCallSeconds * 1000;
    this.timers.push(
      setTimeout(() => {
        this.runTurn(
          "(Time check from the engine: the call has to end now. If a suspect is on the line, they say goodbye. Then Sam wraps up in one or two sentences, tells them the file stays open and they can call back anytime, and ends the call.)",
          false,
        );
      }, Math.max(10_000, max - WRAP_UP_LEAD_MS)),
      setTimeout(() => this.endCall("time limit"), max),
    );
  }

  private onCallerSpeech(text: string): void {
    const said = text.trim();
    if (!said) return;
    this.clearSilenceTimer();
    this.silenceCount = 0;
    this.newLine("caller", said);
    this.line = null;

    let userText = said;
    if (this.interruptedHeard !== null) {
      const heard = this.interruptedHeard.trim();
      userText = heard
        ? `(You were interrupted. The caller only heard: "${heard}")\n${said}`
        : `(You were interrupted before the caller heard anything.)\n${said}`;
      this.interruptedHeard = null;
    }
    this.runTurn(userText, true);
  }

  private onInterrupt(heard: string): void {
    this.clearSilenceTimer();
    this.interruptedHeard = heard ?? "";
    if (this.turnRunning) this.director.abort();
    if (this.line) hub.publish(this.keys, { type: "interrupted", lineId: this.line.id });
    this.line = null;
  }

  /**
   * Queue a model turn. With `preempt`, any reply in progress is cancelled first
   * (the caller spoke); without it, we wait for the current reply to finish.
   */
  private runTurn(userText: string, preempt: boolean): void {
    if (this.ended) return;
    if (preempt && this.turnRunning) this.director.abort();
    const previous = this.turn;
    this.turn = (async () => {
      await previous;
      if (this.ended) return;
      this.turnRunning = true;
      this.clearSilenceTimer();
      this.filter.reset();
      this.line = null;
      this.charsThisTurn = 0;

      const result = await this.director.respond(userText, {
        onText: (delta) => this.speak(delta),
        onEffects: (effects) => this.applyEffects(effects),
      });
      this.turnRunning = false;

      switch (result.status) {
        case "aborted":
          return; // the caller is talking; their next prompt starts the next turn
        case "failed":
          log(`turn failed: ${String(result.error)}`);
          this.speak(FALLBACK_LINES[Math.floor(Math.random() * FALLBACK_LINES.length)] ?? "Say again?");
          this.finishUtterance();
          this.armSilenceTimer();
          return;
        case "ended":
          this.finishUtterance();
          this.timers.push(setTimeout(() => this.endCall("goodbye"), speechMs(this.charsThisTurn) + 1500));
          return;
        case "done":
          this.finishUtterance();
          this.armSilenceTimer();
      }
    })().catch((err) => {
      this.turnRunning = false;
      log(`turn crashed: ${String(err)}`);
    });
  }

  private speak(delta: string): void {
    if (this.ended) return;
    const clean = this.filter.push(delta);
    if (!clean) return;
    this.charsThisTurn += clean.length;
    this.out.send({ type: "text", token: clean, last: false });
    if (!this.line) this.newLine(this.engine.activeSpeaker, clean);
    else hub.publish(this.keys, { type: "line_delta", lineId: this.line.id, text: clean });
  }

  /** Tell Conversation Relay this utterance is complete so it flushes TTS. */
  private finishUtterance(): void {
    this.out.send({ type: "text", token: "", last: true });
    this.line = null;
  }

  private async applyEffects(effects: ToolEffect[]): Promise<void> {
    for (const e of effects) {
      switch (e.kind) {
        case "transfer": {
          const c = this.engine.character(e.to);
          if (!c) break;
          this.out.send({ type: "play", source: `${config.publicBaseUrl}/sounds/transfer.wav`, interruptible: false });
          // Voice is a per-language TTS setting; this switches it for all text sent from now on.
          this.out.send({ type: "config", language: { code: "en-US", ttsProvider: c.voice.ttsProvider, voice: c.voice.voice } });
          this.filter.reset();
          this.line = null; // next words start a new transcript line under the new speaker
          break;
        }
        case "clue": {
          const clue = this.engine.clue(e.clueId);
          if (clue) hub.publish(this.keys, { type: "clue", clueId: clue.id, title: clue.title, summary: clue.summary });
          break;
        }
        case "state":
          this.publishState();
          break;
        case "end_call":
          break; // handled after the goodbye has been spoken
      }
    }
  }

  private armSilenceTimer(): void {
    this.clearSilenceTimer();
    this.silenceTimer = setTimeout(() => {
      this.silenceCount++;
      const note =
        this.silenceCount === 1
          ? "(The caller has gone quiet. The character on the line nudges them with one short, in-character line.)"
          : this.silenceCount === 2
            ? "(Still silence. If a suspect is on the line they lose patience; otherwise Sam asks if the detective is still there. One line.)"
            : "(No response for a long time. Sam says a brief goodbye, mentions they can call back anytime, and ends the call. If a suspect is on the line, transfer to Sam first.)";
      this.runTurn(note, false);
    }, speechMs(this.charsThisTurn) + SILENCE_GRACE_MS);
  }

  private clearSilenceTimer(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = null;
  }

  private newLine(speaker: string, text: string): void {
    const id = this.nextLineId++;
    this.line = { id, speaker };
    const speakerName = speaker === "caller" ? this.init.profile.name ?? "Detective" : this.engine.character(speaker)?.name ?? speaker;
    hub.publish(this.keys, { type: "line", speaker, speakerName, text, lineId: id });
  }

  private publishState(): void {
    hub.publish(this.keys, { type: "state", state: this.engine.snapshot() });
  }

  endCall(reason: string): void {
    if (this.ended) return;
    log(`ending call (${reason})`);
    this.out.send({ type: "end", handoffData: JSON.stringify({ reason }) });
    this.dispose();
  }

  /** WebSocket closed or call ended: stop everything. */
  dispose(): void {
    if (this.ended) return;
    this.ended = true;
    this.director.abort();
    this.clearSilenceTimer();
    for (const t of this.timers) clearTimeout(t);
    hub.publish(this.keys, { type: "call", status: "ended" });
    store.save();
    activeSessions.delete(this);
  }
}

function log(msg: string): void {
  console.log(`[session] ${msg}`);
}
