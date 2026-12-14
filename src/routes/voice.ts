import express, { type Request, type Response, type NextFunction } from "express";
import twilio from "twilio";
import { config, relayWsUrl } from "../config";
import { harrowHouse } from "../game/cases/harrow-house";
import { buildGreeting } from "../llm/prompt";
import { issueTicket } from "../relay/pending";
import { activeSessions } from "../relay/session";
import { hashCaller, store } from "../store/store";

export const voiceRouter = express.Router();
voiceRouter.use(express.urlencoded({ extended: false }));

/** Reject webhooks that weren't signed by Twilio with our auth token. */
function validateTwilio(req: Request, res: Response, next: NextFunction): void {
  if (!config.twilio.validateSignature) return next();
  const signature = req.header("X-Twilio-Signature") ?? "";
  const url = config.publicBaseUrl + req.originalUrl;
  if (config.twilio.authToken && twilio.validateRequest(config.twilio.authToken, signature, url, req.body ?? {})) {
    return next();
  }
  console.warn(`[voice] rejected unsigned webhook ${req.originalUrl}`);
  res.status(403).send("Forbidden");
}

function sayAndHangUp(res: Response, text: string): void {
  const vr = new twilio.twiml.VoiceResponse();
  vr.say({ voice: "Google.en-US-Chirp3-HD-Charon" }, text);
  vr.hangup();
  res.type("text/xml").send(vr.toString());
}

/**
 * Incoming call (from a phone, or from the browser via the TwiML App).
 * Returns <Connect><ConversationRelay> with a personal greeting, the archivist's voice,
 * speech hints, and a one-time ticket for the WebSocket.
 */
voiceRouter.post("/incoming", validateTwilio, (req: Request, res: Response) => {
  const caseFile = harrowHouse;
  const from: string = req.body.From || req.body.Caller || "anonymous";
  const boardId = typeof req.body.boardId === "string" ? req.body.boardId.slice(0, 64) : undefined;

  if (activeSessions.size >= config.limits.maxConcurrentCalls) {
    return sayAndHangUp(res, "All our detectives' lines are busy right now. Please call back in a few minutes.");
  }

  const profile = store.getOrCreate(hashCaller(from), caseFile.id);
  if (!store.registerCall(profile)) {
    return sayAndHangUp(res, "You've worked this case hard today, Detective. The archive is closed until tomorrow. Get some sleep.");
  }

  const greeting = buildGreeting(profile);
  const ticket = issueTicket({ profileId: profile.id, boardId, greeting });
  const hub = caseFile.characters.find((c) => c.isHub)!;

  const vr = new twilio.twiml.VoiceResponse();
  const connect = vr.connect({ action: `${config.publicBaseUrl}/voice/after` });
  connect.conversationRelay({
    url: `${relayWsUrl()}?ticket=${ticket}`,
    welcomeGreeting: greeting,
    welcomeGreetingInterruptible: "speech",
    language: "en-US",
    ttsProvider: hub.voice.ttsProvider,
    voice: hub.voice.voice,
    interruptible: "speech",
    interruptSensitivity: "medium",
    dtmfDetection: true,
    hints: caseFile.transcriptionHints.join(","),
  });
  res.type("text/xml").send(vr.toString());
});

/** <Connect action>: the relay session ended. Just hang up cleanly. */
voiceRouter.post("/after", validateTwilio, (_req: Request, res: Response) => {
  const vr = new twilio.twiml.VoiceResponse();
  vr.hangup();
  res.type("text/xml").send(vr.toString());
});
