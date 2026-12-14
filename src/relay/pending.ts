import { randomBytes } from "node:crypto";

/**
 * One-time tickets that tie a Twilio voice webhook to the WebSocket it opens.
 * The TwiML puts the ticket in the wss:// URL; the upgrade handler must redeem it.
 * Nobody can open a relay session (and spend our credits) without a fresh ticket.
 */
export interface PendingCall {
  profileId: string;
  boardId?: string;
  greeting: string;
  expires: number;
}

const TTL_MS = 60_000;
const pending = new Map<string, PendingCall>();

export function issueTicket(call: Omit<PendingCall, "expires">): string {
  const ticket = randomBytes(18).toString("base64url");
  pending.set(ticket, { ...call, expires: Date.now() + TTL_MS });
  for (const [k, v] of pending) if (v.expires < Date.now()) pending.delete(k);
  return ticket;
}

export function redeemTicket(ticket: string | null): PendingCall | null {
  if (!ticket) return null;
  const call = pending.get(ticket);
  pending.delete(ticket);
  if (!call || call.expires < Date.now()) return null;
  return call;
}
