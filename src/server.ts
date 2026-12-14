import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { WebSocketServer } from "ws";
import { config, relayWsUrl } from "./config";
import { harrowHouse } from "./game/cases/harrow-house";
import { redeemTicket } from "./relay/pending";
import type { InboundMessage } from "./relay/protocol";
import { CallSession } from "./relay/session";
import { apiRouter } from "./routes/api";
import { voiceRouter } from "./routes/voice";
import { store } from "./store/store";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const app = express();
app.set("trust proxy", true);
app.use("/voice", voiceRouter);
app.use("/api", apiRouter);
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/vendor/twilio-voice.min.js", (_req, res) =>
  res.sendFile(path.join(root, "node_modules/@twilio/voice-sdk/dist/twilio.min.js")),
);
app.use(express.static(path.join(root, "public")));

const server = createServer(app);

/**
 * Conversation Relay WebSocket. Only Twilio, holding a fresh ticket from our own
 * TwiML, can open a session.
 */
const wss = new WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/relay") return socket.destroy();
  const call = redeemTicket(url.searchParams.get("ticket"));
  const profile = call ? store.get(call.profileId) : undefined;
  if (!call || !profile) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    return socket.destroy();
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    const session = new CallSession(
      {
        send: (msg) => {
          if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
        },
        close: () => ws.close(),
      },
      { caseFile: harrowHouse, profile, greeting: call.greeting, boardId: call.boardId },
    );

    ws.on("message", (data) => {
      let msg: InboundMessage;
      try {
        msg = JSON.parse(data.toString()) as InboundMessage;
      } catch {
        return;
      }
      session.handle(msg);
    });
    ws.on("close", () => session.dispose());
    ws.on("error", (err) => console.error("[relay] socket error", err));
  });
});

server.listen(config.port, () => {
  console.log(`Cold Case Hotline listening on :${config.port}`);
  console.log(`  Voice webhook : ${config.publicBaseUrl}/voice/incoming`);
  console.log(`  Relay socket  : ${relayWsUrl()}`);
  console.log(`  Case board    : ${config.publicBaseUrl}/`);
  console.log(`  Claude model  : ${config.claude.model} (effort ${config.claude.effort}${config.claude.fastMode ? ", fast mode" : ""})`);
});
