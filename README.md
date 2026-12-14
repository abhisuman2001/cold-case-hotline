# ☎ Cold Case Hotline

**Call a phone number. Interrogate three AI suspects, each with their own voice. Crack a fifteen-year-old murder.**

Cold Case Hotline is a voice-first murder mystery played over a real phone call. Archivist Sam Reyes answers, pulls old police records for you, and patches you through to the suspects. Each suspect has a distinct voice and personality, lies to protect their secrets, remembers you between calls, and cracks only when you confront them with the right evidence. A live case board in your browser pins up evidence as you uncover it.

> **Twilio Voice AI Hackathon · Track 2: The Voice-First NPC**
> Built with **Twilio Conversation Relay** + **Claude** (Anthropic).

| | |
|---|---|
| 📞 **Play by phone** | `+1 (XXX) XXX-XXXX` *(add before submitting)* |
| 🌐 **Play in the browser** | `https://<your-deployment>/` (click **Call the hotline**) |
| 🎬 **Demo video** | `https://youtube.com/...` |

---

## What makes it different

* **A cast, not a chatbot.** Four characters share one phone line. The voice changes mid-call, using Conversation Relay `config` messages, every time you're patched through.
* **The mystery can't be spoiled.** The LLM improvises the performance; a deterministic game engine owns the evidence. A suspect can't confess until you've earned it, so you can't just ask "who did it?".
* **They remember you.** Call back tomorrow and Leo is still annoyed that you threatened his food truck. Progress, strikes, rank and each character's memories of you persist per caller.
* **Real conversation mechanics.** Streamed tokens for a fast first word, barge-in at any time (the character knows exactly where you cut them off), silence nudges in character, keypad shortcuts (0 = back to Sam, 9 = hint), and in-world recovery from errors.
* **A board you can watch.** Suspect composure bars drop, evidence cards slam onto the cork with red string, and the transcript streams live. Phone callers can link it with a 4-digit case code.

## How to play

1. Call. Tell Sam your name.
2. Ask Sam for records: elevator logs, the bar ledger, the weather, phone records…
3. Say who you want to talk to: *"Put me through to the bartender."*
4. Catch lies. Confront suspects with evidence and they'll crack.
5. Stuck? Ask Sam for a hint, or press **9**.
6. Back with Sam (or press **0**), make your accusation: **who, why, and how**. Three wrong accusations and the case is taken off your desk.

---

## Architecture

```mermaid
flowchart LR
  Caller(["📞 Caller<br/>phone or browser"]) -->|PSTN / Voice JS SDK| TV[Twilio Voice]
  TV -->|POST /voice/incoming| TwiML["Express<br/>TwiML + one-time ticket"]
  TwiML -->|"&lt;Connect&gt;&lt;ConversationRelay&gt;<br/>greeting · voice · hints"| TV
  TV <-->|"WebSocket /relay<br/>STT text ⇄ tokens · interrupt · config(voice)"| S[CallSession]
  S <-->|streaming + tools| D["Director<br/>Claude Opus 5.5"]
  D -->|reveal_clue · transfer_line · make_accusation…| E["GameEngine<br/>evidence graph · rules · hints"]
  E --> P[(Caller profiles<br/>progress + memories)]
  S -->|SSE| B["Case Board<br/>(browser)"]
```

| Piece | File | What it does |
|---|---|---|
| Voice webhook | [src/routes/voice.ts](src/routes/voice.ts) | Signature-validated TwiML: personal zero-latency greeting, archivist's voice, speech hints, DTMF, one-time WebSocket ticket |
| Call session | [src/relay/session.ts](src/relay/session.ts) | Conversation Relay protocol: turn-taking, barge-in, voice switching, transfer sound, silence nudges, call time cap, board events |
| Director | [src/llm/director.ts](src/llm/director.ts) | Streams Claude tokens straight to TTS; tool loop; aborts instantly on interruption; append-only history |
| Prompting | [src/llm/prompt.ts](src/llm/prompt.ts) | Byte-stable system prompt (cached every turn) + per-call context (returning-caller memory) |
| Game engine | [src/game/engine.ts](src/game/engine.ts) | Evidence prerequisites, composure, hints, accusations, strikes, rank |
| Tools | [src/game/tools.ts](src/game/tools.ts) | 8 Claude tools with strict schemas + zod validation |
| Case file | [src/game/cases/harrow-house.ts](src/game/cases/harrow-house.ts) | The story, characters, voices and evidence graph: data, not code |
| Case board | [public/](public/) | Noir corkboard UI, browser calling, live SSE feed |

The full design (characters, evidence graph, conversation rules, decisions) is in [docs/DESIGN.md](docs/DESIGN.md).

### Latency and quality choices

* **Zero-latency greeting:** TwiML `welcomeGreeting`, personalized from the caller's profile without a model call.
* **Streaming:** every Claude text delta goes straight to Conversation Relay as a `text` token.
* **Prompt caching:** the system prompt and tools never change during a call, and history is append-only, so every turn reuses the cached prefix.
* **Effort `low`**, plus optional fast mode (`LLM_FAST_MODE=true`) for about 2.5× faster output.
* **Interruptions:** on `interrupt`, generation is aborted, and the next turn tells Claude exactly what the caller heard (`utteranceUntilInterrupt`).
* **Resilience:** server-side refusal fallback, one retry on dropped streams, and in-character "bad line" recovery. The call never goes dead.

---

## Run it yourself

**Requirements:** Node 20+, a Twilio account (upgraded; Conversation Relay isn't on trial accounts), a Twilio phone number, and Claude API access.

```bash
git clone <this repo> && cd cold-case-hotline
npm install
cp .env.example .env          # fill in the values (see below)
npm run sounds                # generates public/sounds/transfer.wav
npm test                      # engine + speech filter tests
```

**1. Play in your terminal first (no Twilio minutes):**

```bash
ant auth login                # or set ANTHROPIC_API_KEY in .env
npm run play -- --fresh
```

**2. Expose your server** (Conversation Relay needs a public `wss://` URL):

```bash
ngrok http 8080               # put the https URL in PUBLIC_BASE_URL
npm run dev
```

**3. Point your Twilio number at it:** Console → Phone Numbers → your number → *A call comes in* → Webhook `POST https://<PUBLIC_BASE_URL>/voice/incoming`.

**4. (Optional) Browser calling:** create an API Key (Console → API keys) and a **TwiML App** whose Voice Request URL is the same `/voice/incoming`. Put `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET` and `TWILIO_TWIML_APP_SID` in `.env`, then open `PUBLIC_BASE_URL` and click **Call the hotline**.

| Variable | Purpose |
|---|---|
| `PUBLIC_BASE_URL` | Public https URL of the server (no trailing slash) |
| `ANTHROPIC_API_KEY` | Claude API key (or use `ant auth login` locally) |
| `LLM_MODEL` / `LLM_EFFORT` / `LLM_FAST_MODE` | Model (default `claude-opus-5-5`), effort (`low`), fast mode |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` | Webhook signature validation + browser tokens |
| `TWILIO_PHONE_NUMBER` | Shown on the case board |
| `TWILIO_API_KEY_SID` / `_SECRET` / `TWILIO_TWIML_APP_SID` | Browser calling |
| `MAX_CALL_SECONDS`, `MAX_CALLS_PER_CALLER_PER_DAY`, `MAX_CONCURRENT_CALLS` | Abuse and cost limits |

Open `/#demo` to watch a scripted game on the board without placing a call.

### Changing voices

Voices live in the case file. Defaults are Google Chirp3-HD voices. For even more distinct characters, switch any character to ElevenLabs (`ttsProvider: "ElevenLabs"`, `voice: "<voice id>"`). See Twilio's [voice configuration guide](https://www.twilio.com/docs/voice/conversationrelay/voice-configuration).

---

## Safety & privacy

* Twilio webhooks are signature-validated; the relay WebSocket only opens with a one-time ticket issued by our own TwiML.
* Phone numbers are stored only as a salted hash. The board never shows them.
* Per-caller daily limits, a per-call time cap, and a concurrent-call cap.
* Characters never give real-world harmful detail (no doses, no methods) and stay in character under pressure.

## License

[MIT](LICENSE). The story *The Last Toast at Harrow House* and all characters are original to this project.
