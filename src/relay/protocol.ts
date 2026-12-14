/** Conversation Relay WebSocket messages (https://www.twilio.com/docs/voice/conversationrelay/websocket-messages). */

export type InboundMessage =
  | {
      type: "setup";
      sessionId: string;
      callSid: string;
      from: string;
      to: string;
      direction?: string;
      customParameters?: Record<string, string>;
    }
  | { type: "prompt"; voicePrompt: string; lang?: string; last: boolean }
  | { type: "interrupt"; utteranceUntilInterrupt: string; durationUntilInterruptMs: number }
  | { type: "dtmf"; digit: string }
  | { type: "info"; name: string; value: unknown }
  | { type: "error"; description: string };

export type OutboundMessage =
  | { type: "text"; token: string; last: boolean; interruptible?: boolean; preemptible?: boolean }
  | { type: "play"; source: string; loop?: number; preemptible?: boolean; interruptible?: boolean }
  | { type: "config"; language: { code: string; ttsProvider: string; voice: string } }
  | { type: "end"; handoffData?: string };
