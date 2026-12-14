import express, { type Request, type Response } from "express";
import twilio from "twilio";
import { boardKeys, hub } from "../board/hub";
import { config } from "../config";
import { harrowHouse } from "../game/cases/harrow-house";
import { store } from "../store/store";

export const apiRouter = express.Router();
apiRouter.use(express.json({ limit: "4kb" }));

const browserCallingEnabled = () =>
  !!(config.twilio.accountSid && config.twilio.apiKeySid && config.twilio.apiKeySecret && config.twilio.twimlAppSid);

apiRouter.get("/config", (_req, res) => {
  const cf = harrowHouse;
  res.json({
    phoneNumber: config.twilio.phoneNumber || null,
    browserCalling: browserCallingEnabled(),
    caseNumber: cf.number,
    caseTitle: cf.title,
    characters: cf.characters.map((c) => ({ id: c.id, name: c.name, role: c.role, isSuspect: c.isSuspect })),
    totalClues: cf.clues.length,
  });
});

// Small per-IP limiter for token minting.
const tokenHits = new Map<string, { count: number; reset: number }>();
function allowToken(ip: string): boolean {
  const now = Date.now();
  const hit = tokenHits.get(ip);
  if (!hit || hit.reset < now) {
    tokenHits.set(ip, { count: 1, reset: now + 60 * 60 * 1000 });
    return true;
  }
  hit.count++;
  return hit.count <= 20;
}

/**
 * Voice JS SDK access token so the case board can place a call from the browser.
 * Identity is a random id the browser keeps in localStorage, which is also what makes
 * the suspects remember a browser player between calls.
 */
apiRouter.post("/token", (req: Request, res: Response) => {
  if (!browserCallingEnabled()) return res.status(503).json({ error: "Browser calling is not configured." });
  if (!allowToken(req.ip ?? "unknown")) return res.status(429).json({ error: "Too many requests." });

  const raw = typeof req.body?.identity === "string" ? req.body.identity : "";
  const identity = /^det_[a-zA-Z0-9]{8,40}$/.test(raw) ? raw : null;
  if (!identity) return res.status(400).json({ error: "Bad identity." });

  const { AccessToken } = twilio.jwt;
  const token = new AccessToken(config.twilio.accountSid, config.twilio.apiKeySid, config.twilio.apiKeySecret, {
    identity,
    ttl: 15 * 60,
  });
  token.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: config.twilio.twimlAppSid, incomingAllow: false }));
  res.json({ token: token.toJwt(), identity });
});

/**
 * Live case board feed (server-sent events).
 *   ?boardId=...  board opened by a browser call
 *   ?code=1234    phone caller typed the case code Sam gave them
 */
apiRouter.get("/board/events", (req: Request, res: Response) => {
  const boardId = typeof req.query.boardId === "string" ? req.query.boardId : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";

  if (/^[a-zA-Z0-9-]{8,64}$/.test(boardId)) return hub.subscribe(`board:${boardId}`, res);
  if (/^\d{4}$/.test(code) && store.findByCaseCode(code)) {
    const [key] = boardKeys(code);
    return hub.subscribe(key!, res);
  }
  res.status(404).json({ error: "Unknown case code." });
});
