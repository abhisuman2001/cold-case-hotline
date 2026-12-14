import type { Response } from "express";
import type { BoardSnapshot } from "../game/engine";

export type BoardEvent =
  | { type: "state"; state: BoardSnapshot }
  | { type: "line"; speaker: string; speakerName: string; text: string; lineId: number }
  | { type: "line_delta"; lineId: number; text: string }
  | { type: "interrupted"; lineId: number }
  | { type: "clue"; clueId: string; title: string; summary: string }
  | { type: "call"; status: "live" | "ended" };

interface Channel {
  clients: Set<Response>;
  /** Replayed to a board that connects mid-call. */
  lastState?: BoardEvent;
  history: BoardEvent[];
}

const HISTORY_LIMIT = 200;

/** Server-sent events fan-out: one channel per board (browser call id or case code). */
class BoardHub {
  private channels = new Map<string, Channel>();

  private channel(key: string): Channel {
    let ch = this.channels.get(key);
    if (!ch) {
      ch = { clients: new Set(), history: [] };
      this.channels.set(key, ch);
    }
    return ch;
  }

  publish(keys: string[], event: BoardEvent): void {
    const data = `data: ${JSON.stringify(event)}\n\n`;
    for (const key of keys) {
      const ch = this.channel(key);
      if (event.type === "state") ch.lastState = event;
      else {
        ch.history.push(event);
        if (ch.history.length > HISTORY_LIMIT) ch.history.splice(0, ch.history.length - HISTORY_LIMIT);
      }
      for (const res of ch.clients) res.write(data);
    }
  }

  /** New call on this channel: forget the previous call's transcript. */
  resetHistory(keys: string[]): void {
    for (const key of keys) this.channel(key).history = [];
  }

  subscribe(key: string, res: Response): void {
    const ch = this.channel(key);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.write(": connected\n\n");
    if (ch.lastState) res.write(`data: ${JSON.stringify(ch.lastState)}\n\n`);
    for (const e of ch.history) res.write(`data: ${JSON.stringify(e)}\n\n`);
    ch.clients.add(res);

    const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
    res.on("close", () => {
      clearInterval(ping);
      ch.clients.delete(res);
    });
  }
}

export const hub = new BoardHub();

export function boardKeys(caseCode: string, boardId?: string): string[] {
  const keys = [`code:${caseCode}`];
  if (boardId) keys.push(`board:${boardId}`);
  return keys;
}
