# Devpost submission draft

Fill in the placeholders, then paste the text into the Devpost form. Headings match the five judging criteria so the judges (and any AI-assisted review) can score it easily.

---

## Cold Case Hotline

**Call a phone number. Interrogate three AI suspects. Crack a fifteen-year-old murder.**

📞 **Call:** +1 (XXX) XXX-XXXX · 🌐 **Play in your browser:** https://… · 🎬 **Video:** https://youtube.com/…

### What it does
Cold Case Hotline is a murder mystery you play entirely by voice. Archivist Sam Reyes of the Port Bellamy Police answers, briefs you on a 2011 poisoning at a seaside hotel, pulls old records on request, and patches you through to three suspects: the widow, the bartender and the hotel doctor. Each one has their own voice and personality, lies to protect a secret, and cracks only when you confront them with the evidence that exposes them. When you're ready, you accuse through Sam: who, why and how. Hang up halfway and call back tomorrow: your progress, your rank and every suspect's memory of you are still there.

### Who it's for
People who love mysteries, escape rooms and audio drama, playing on any phone, even a landline, with no app and no screen. It's also a showcase for brands, museums and educators: the case format is data, so new cases (historical figures, training scenarios, interactive fiction) drop in without code changes.

### How we built it (Technological implementation)
* **Twilio Conversation Relay** handles speech recognition, TTS and barge-in. Our Node/TypeScript server speaks the Conversation Relay WebSocket protocol directly.
* **Mid-call voice switching.** When the caller is patched through, the server sends a Conversation Relay `config` message with the new character's voice and plays a synthesized switchboard sound. Four distinct voices share one call.
* **Claude Opus 5.5 as the director.** One model performs every character, so suspects can react to what you said to someone else. Tokens stream straight into Twilio TTS. Effort is set low for speed, and the byte-stable system prompt is prompt-cached on every turn.
* **A deterministic game engine behind tool calls.** Claude must call `reveal_clue` before a character says a secret; the engine checks the evidence graph and replies ALLOWED or NOT ALLOWED. The mystery can't be spoiled by "just tell me who did it", and the hint system always knows your best next lead. 8 tools with strict schemas, validated again with zod.
* **Interruption-accurate memory.** On `interrupt` we abort generation, and the next turn tells Claude exactly what the caller heard (`utteranceUntilInterrupt`), so characters never assume you heard the end of a sentence you cut off.
* **Persistence:** per-caller profiles (salted-hash phone ID) store progress, strikes, rank and up to three memories per character.
* **Live case board:** server-sent events drive a browser corkboard with composure meters, evidence cards and a streaming transcript. Calls can also be placed from the board with the **Twilio Voice JS SDK**.
* **Security:** Twilio signature validation on webhooks, one-time tickets for the relay WebSocket, rate limits, call caps, no secrets in the repo.

### Design: making the call feel real
* A personalized greeting is spoken by TwiML before any model call, so there's no dead air on pickup.
* Short spoken turns with verbal tells: Margaret says "Honestly," when she lies, Leo says "look, look, look" when cornered, and Dr. Marsh gets more helpful the more she's hiding.
* Silence handling in character, keypad shortcuts (0 = back to Sam, 9 = hint), and errors become "the line's crackling, say that again?" instead of a dropped call.
* A transfer click-and-ring between characters makes the switch obvious by ear alone.

### Potential impact
A replayable, memorable experience people call back to, on the most accessible device there is. The same architecture (an ensemble cast + an engine that gates what an LLM may reveal) fits language practice, corporate training simulations, museum "talk to history" lines, and accessible games for blind and low-vision players.

### What's new here (Innovation)
Most voice agents are one persona answering questions. Cold Case Hotline is an **ensemble cast on a single phone line**, with **live voice switching**, **cross-call memory per character**, and an **LLM-improvises / engine-decides** split that makes an AI mystery fair and unspoilable.

### Challenges we ran into
*Fill in from your own experience, e.g. tuning when suspects crack, keeping turns short, latency tuning.*

### What's next
More cases, SMS case files, multilingual suspects, and a "write your own case" format for creators.

### Built with
Twilio Conversation Relay · Twilio Voice · Twilio Voice JS SDK · Claude (Anthropic) · Node.js · TypeScript · Express · WebSockets · Server-Sent Events

### Testing instructions for judges
1. **Phone:** call +1 (XXX) XXX-XXXX. **Browser:** open https://… and click *Call the hotline* (allow microphone; headphones recommended).
2. Fastest path to the twist: ask Sam for the **bar ledger** → "put me through to the bartender" → confront Leo about the missing bottles → ask who he saw on the stairs.
3. Stuck? Say "Sam, give me a hint" or press **9**. Press **0** to get back to Sam.
4. Phone callers: ask Sam for your **case code** and type it into the board to watch it live.
