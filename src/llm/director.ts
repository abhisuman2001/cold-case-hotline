import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config";
import type { GameEngine } from "../game/engine";
import { runTool, type ToolEffect } from "../game/tools";

const client = new Anthropic({ maxRetries: 1, timeout: 30_000 });

const BETAS: Anthropic.Beta.AnthropicBeta[] = [
  // If a safety classifier declines a turn mid-mystery, another model finishes it instead of dead air.
  "server-side-fallback-2026-07-01",
  // Lets us choose "drop_block" so a history mismatch degrades instead of failing the call.
  "thinking-binding-controls-2026-08-01",
];

export interface TurnHooks {
  /** A chunk of speech for the CURRENT speaker. */
  onText: (delta: string) => void;
  /** Tool side effects (voice switch, board update). Awaited before the model continues. */
  onEffects: (effects: ToolEffect[]) => Promise<void> | void;
}

export type TurnResult =
  | { status: "done" }
  | { status: "ended" }
  | { status: "aborted" }
  | { status: "failed"; error: unknown };

/**
 * Drives one Claude conversation for one phone call.
 * History is append-only: the system prompt and tools never change, and turns are never
 * edited, which keeps prompt caching and Claude's preserved thinking valid all call long.
 */
export class Director {
  readonly messages: Anthropic.Beta.BetaMessageParam[] = [];
  private current: { abort: () => void } | null = null;
  private aborted = false;

  constructor(
    private readonly engine: GameEngine,
    private readonly system: string,
    private readonly tools: Anthropic.Beta.BetaTool[],
    callContext: string,
    greeting: string,
  ) {
    this.messages.push({ role: "user", content: callContext });
    this.messages.push({ role: "assistant", content: greeting });
  }

  /** Stop the in-flight generation (caller barged in). */
  abort(): void {
    this.aborted = true;
    this.current?.abort();
  }

  /**
   * One conversational turn: add the caller's words (or an engine note), then stream
   * the reply, running tools until the model is done speaking.
   */
  async respond(userText: string, hooks: TurnHooks): Promise<TurnResult> {
    this.aborted = false;
    this.messages.push({ role: "user", content: userText });
    let transientRetries = 0;

    for (let step = 0; step < 6; step++) {
      if (this.aborted) return { status: "aborted" };

      const stream = client.beta.messages.stream({
        model: config.claude.model,
        max_tokens: 4096,
        betas: BETAS,
        system: this.system,
        tools: this.tools,
        messages: this.messages,
        cache_control: { type: "ephemeral" },
        thinking: { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } },
        output_config: { effort: config.claude.effort },
        fallbacks: "default",
        ...(config.claude.fastMode ? { speed: "fast" as const } : {}),
      });
      this.current = stream;
      stream.on("text", (delta) => {
        if (!this.aborted) hooks.onText(delta);
      });

      let message: Anthropic.Beta.BetaMessage;
      try {
        message = await stream.finalMessage();
        transientRetries = 0;
      } catch (err) {
        if (this.aborted || err instanceof Anthropic.APIUserAbortError) return { status: "aborted" };
        if (err instanceof Anthropic.APIError || transientRetries++ >= 1) return { status: "failed", error: err };
        continue; // dropped connection / unparseable tool JSON: re-issue the same turn once
      } finally {
        this.current = null;
      }
      if (this.aborted) return { status: "aborted" };

      // Append the full content (thinking blocks included) exactly as returned.
      this.messages.push({ role: "assistant", content: message.content });

      if (message.stop_reason === "refusal") return { status: "done" };
      const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (toolUses.length === 0) return { status: "done" };
      if (message.stop_reason === "max_tokens") return { status: "done" }; // never run a truncated tool call

      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      const effects: ToolEffect[] = [];
      for (const use of toolUses) {
        const outcome = runTool(this.engine, use.name, use.input);
        effects.push(...outcome.effects);
        results.push({ type: "tool_result", tool_use_id: use.id, content: outcome.content, is_error: outcome.isError });
        log(`tool ${use.name}(${JSON.stringify(use.input)}) -> ${outcome.content.slice(0, 120)}`);
      }
      this.messages.push({ role: "user", content: results });
      await hooks.onEffects(effects);

      if (effects.some((e) => e.kind === "end_call")) return { status: "ended" };
    }
    return { status: "done" };
  }
}

function log(msg: string): void {
  if (process.env.DEBUG_DIRECTOR !== "false") console.log(`[director] ${msg}`);
}
