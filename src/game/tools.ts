import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { GameEngine } from "./engine";
import type { CaseFile } from "./types";

/** Side effects a tool call asks the call session to perform. */
export type ToolEffect =
  | { kind: "transfer"; to: string }
  | { kind: "clue"; clueId: string }
  | { kind: "end_call" }
  | { kind: "state" };

export interface ToolOutcome {
  content: string;
  isError?: boolean;
  effects: ToolEffect[];
}

/**
 * Tool definitions are generated from the case file once per case, in a fixed order,
 * so the `tools` array is byte-identical on every request (prompt-cache friendly).
 */
export function buildTools(cf: CaseFile): Anthropic.Beta.BetaTool[] {
  const characterIds = cf.characters.map((c) => c.id);
  const suspectIds = cf.characters.filter((c) => c.isSuspect).map((c) => c.id);
  const tool = (t: Omit<Anthropic.Beta.BetaTool, "strict" | "eager_input_streaming">): Anthropic.Beta.BetaTool => ({
    ...t,
    strict: true,
    eager_input_streaming: true,
  });

  return [
    tool({
      name: "transfer_line",
      description:
        "Patch the phone line through to another character. Call this when the caller asks to speak to someone else, or when a suspect hangs up on them. The current character should say a short sign-off line BEFORE calling this. After the tool returns, continue speaking AS the new character (they pick up the phone).",
      input_schema: {
        type: "object",
        properties: { to: { type: "string", enum: characterIds } },
        required: ["to"],
        additionalProperties: false,
      },
    }),
    tool({
      name: "reveal_clue",
      description:
        "Ask the game engine for permission to reveal a clue. Call it BEFORE the character says the secret out loud. If the result says not allowed, the character must NOT reveal it; deflect in character instead. Records clues (holder: records) can only be revealed by the archivist.",
      input_schema: {
        type: "object",
        properties: { clue_id: { type: "string", enum: cf.clues.map((c) => c.id) } },
        required: ["clue_id"],
        additionalProperties: false,
      },
    }),
    tool({
      name: "get_hint",
      description: "Archivist only. Returns the best next lead for a stuck caller. Rephrase it in your own voice; never read it verbatim.",
      input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    }),
    tool({
      name: "set_detective_name",
      description: "Save the name the caller wants to be called (e.g. 'Priya', 'Detective Jones'). Use once you learn it.",
      input_schema: {
        type: "object",
        properties: { name: { type: "string" } },
        required: ["name"],
        additionalProperties: false,
      },
    }),
    tool({
      name: "remember",
      description:
        "Save a short memory a character will keep about this detective for future calls: a threat, a kindness, a joke, an accusation. Use sparingly, only for memorable moments, at most once per character per call.",
      input_schema: {
        type: "object",
        properties: {
          character: { type: "string", enum: characterIds },
          note: { type: "string", description: "One sentence, from the character's point of view." },
        },
        required: ["character", "note"],
        additionalProperties: false,
      },
    }),
    tool({
      name: "make_accusation",
      description:
        "Archivist only. File the caller's formal accusation once they have clearly named who did it, why (motive) and how (method). Map their words to the closest options. If they haven't given a motive or method, ask before calling.",
      input_schema: {
        type: "object",
        properties: {
          suspect: { type: "string", enum: suspectIds },
          motive: { type: "string", enum: cf.motives.map((m) => m.id) },
          method: { type: "string", enum: cf.methods.map((m) => m.id) },
        },
        required: ["suspect", "motive", "method"],
        additionalProperties: false,
      },
    }),
    tool({
      name: "reopen_case",
      description: "Archivist only. Reset the case so the caller can play again from the start. Only when the caller explicitly asks to start over.",
      input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    }),
    tool({
      name: "end_call",
      description: "Hang up. Say a short in-character goodbye FIRST, then call this. Use when the caller says goodbye or asks to end the call.",
      input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    }),
  ];
}

const schemas = {
  transfer_line: z.object({ to: z.string() }),
  reveal_clue: z.object({ clue_id: z.string() }),
  get_hint: z.object({}),
  set_detective_name: z.object({ name: z.string().min(1).max(60) }),
  remember: z.object({ character: z.string(), note: z.string().min(1).max(300) }),
  make_accusation: z.object({ suspect: z.string(), motive: z.string(), method: z.string() }),
  reopen_case: z.object({}),
  end_call: z.object({}),
} as const;

type ToolName = keyof typeof schemas;

function isToolName(name: string): name is ToolName {
  return name in schemas;
}

/** Validate a tool call's input and run it against the engine. Never throws. */
export function runTool(engine: GameEngine, name: string, input: unknown): ToolOutcome {
  if (!isToolName(name)) return { content: `Unknown tool ${name}.`, isError: true, effects: [] };
  const parsed = schemas[name].safeParse(input);
  if (!parsed.success) {
    return { content: JSON.stringify({ INVALID_JSON: JSON.stringify(input) }), isError: true, effects: [] };
  }
  const hubOnly = ["get_hint", "make_accusation", "reopen_case"];
  if (hubOnly.includes(name) && engine.activeSpeaker !== engine.hub.id) {
    return {
      content: `Only ${engine.hub.name} can do that. Offer to transfer the caller back to ${engine.hub.name}.`,
      isError: true,
      effects: [],
    };
  }

  switch (name) {
    case "transfer_line": {
      const { to } = schemas.transfer_line.parse(input);
      if (to === engine.activeSpeaker) return { content: `Already speaking as ${to}.`, effects: [] };
      const c = engine.transfer(to);
      if (!c) return { content: `No character ${to}.`, isError: true, effects: [] };
      const memories = engine.profile.memories[c.id] ?? [];
      return {
        content:
          `Line transferred. You are now ${c.name}, picking up the phone. Speak only as ${c.name} until another transfer.` +
          (memories.length ? ` ${c.name} remembers from earlier calls: ${memories.join(" | ")}` : ""),
        effects: [{ kind: "transfer", to: c.id }, { kind: "state" }],
      };
    }
    case "reveal_clue": {
      const { clue_id } = schemas.reveal_clue.parse(input);
      const r = engine.revealClue(clue_id);
      if (!r.ok) return { content: `NOT ALLOWED. ${r.reason}`, effects: [] };
      if (r.alreadyFound) return { content: `Already on the board: ${r.clue.summary}. You may refer to it.`, effects: [] };
      return {
        content: `ALLOWED. Reveal this now, in character and in your own words: ${r.clue.summary}`,
        effects: [{ kind: "clue", clueId: r.clue.id }, { kind: "state" }],
      };
    }
    case "get_hint":
      return { content: engine.hint(), effects: [] };
    case "set_detective_name": {
      const { name: detective } = schemas.set_detective_name.parse(input);
      engine.setName(detective);
      return { content: `Saved. Call them ${engine.profile.name}.`, effects: [{ kind: "state" }] };
    }
    case "remember": {
      const { character, note } = schemas.remember.parse(input);
      return engine.remember(character, note)
        ? { content: "Remembered.", effects: [] }
        : { content: `No character ${character}.`, isError: true, effects: [] };
    }
    case "make_accusation": {
      const { suspect, motive, method } = schemas.make_accusation.parse(input);
      const r = engine.accuse(suspect, motive, method);
      const effects: ToolEffect[] = [{ kind: "state" }];
      switch (r.outcome) {
        case "solved":
          return {
            content: `CASE SOLVED. Score ${r.score}/100, rank ${r.rank}. Congratulate them warmly, tell them their rank, and tell them Dr. Marsh has been charged. Ask if they want to start the case over or hang up.`,
            effects,
          };
        case "right_suspect_weak_case":
          return {
            content: `The district attorney sends it back: right suspect, but the ${r.wrong.join(" and ")} won't hold up in court. No strike. Tell them to dig a little more.`,
            effects,
          };
        case "wrong_suspect":
          return {
            content: `WRONG. The DA rejects it. Strike ${r.strikes}; ${r.strikesLeft} left before the case gets kicked upstairs. Don't reveal who did it.`,
            effects,
          };
        case "case_closed_unsolved":
          return {
            content: `Three strikes. The case has been taken off their desk. Be kind. Offer to reopen the case so they can try again.`,
            effects,
          };
        case "already_solved":
          return { content: `Already solved, rank ${r.rank}. Offer to reopen it if they want to replay.`, effects: [] };
        case "invalid":
          return { content: r.reason, isError: true, effects: [] };
      }
      return { content: "Unhandled accusation outcome.", isError: true, effects: [] };
    }
    case "reopen_case":
      engine.reopen();
      return {
        content: "Case reopened from scratch. Give them a one-sentence re-briefing and ask who they want to talk to first.",
        effects: [{ kind: "state" }],
      };
    case "end_call":
      return { content: "Hanging up after your last line is spoken. Do not say anything else.", effects: [{ kind: "end_call" }] };
  }
}
