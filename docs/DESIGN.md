# Cold Case Hotline: Design

> **Track 2: Voice-First NPC.** Call a phone number, talk to a police archivist, and get patched through to three suspects in a fifteen-year-old murder. Each suspect has a distinct voice, lies in character, remembers you between calls, and cracks only when you confront them with the right evidence. A live "case board" in the browser fills in as you play.

---

## 1. Why this wins (mapped to the judging criteria)

| Criterion | What we do about it |
|---|---|
| **Technological implementation** | Conversation Relay with **mid-call voice switching** (`config` messages), token streaming from Claude straight into Twilio TTS, **interruption-accurate memory** (we store only what the caller actually heard, from `utteranceUntilInterrupt`), tool calling to a **deterministic game engine**, per-caller persistence, and a live board fed over SSE. |
| **Design** | Under a second to the first word (static greeting from TwiML, streamed tokens), short spoken turns, a "line transfer" sound between characters, silence nudges in character, graceful recovery when the model or network fails ("the line crackles… say that again, Detective?"), and a hint system so no caller gets stuck. |
| **Potential impact** | A memorable experience people want to **call back** to: progress, suspects' grudges, and your detective rank persist between calls. It's an audio-first game for people who can't or don't want to look at a screen, and it works on any phone, including a landline. |
| **Innovation** | Not a chatbot with one persona. It's a **multi-character ensemble** on one phone line, where the engine, not the LLM, decides what a suspect is allowed to reveal. The LLM improvises; the engine keeps the mystery fair and unspoilable. |
| **Presentation** | The demo video opens on a live call with the board lighting up, shows a suspect cracking, and ends with the "CASE CLOSED" stamp (see `DEMO_SCRIPT.md`). |

---

## 2. The experience

### 2.1 Cast

| ID | Character | Role | Voice (default, Google Chirp3-HD) | Personality |
|---|---|---|---|---|
| `dispatcher` | **Sam Reyes** | Archivist, Port Bellamy PD Cold Case Unit; the hub | `en-US-Chirp3-HD-Charon` | Dry, warm, has seen everything; calls you "Detective" |
| `margaret` | **Margaret Harrow** | The victim's widow | `en-US-Chirp3-HD-Kore` | Composed, cutting, aristocratic; says "Honestly," when she lies |
| `leo` | **Leo Vance** | Bartender that night, now runs a food truck | `en-US-Chirp3-HD-Puck` | Fast talker, jokes when nervous, over-explains |
| `elena` | **Dr. Elena Marsh** | Hotel physician, ran a free clinic in the east wing | `en-US-Chirp3-HD-Aoede` | Calm, kind, precise. The killer, and the most sympathetic person in the story |

Voices are configured per case file. Swap in ElevenLabs voice IDs for even more distinct characters.

### 2.2 Case 001: "The Last Toast at Harrow House"

**New Year's Eve, 2011. Harrow House Hotel, Port Bellamy.** At 11:30 PM, owner **Victor Harrow** left his own party for his fourth-floor study to "make a call" and asked for champagne. At 12:10 AM the bartender found him dead at his desk. The coroner first said heart failure. Weeks later, toxicology found **digoxin**, a heart medication, in his champagne glass. Three people had reason and opportunity. Nobody was charged. The case went cold.

**The truth (the solution).** Victor had secretly agreed to sell the hotel to Calloway Developments, and the east wing, home of Dr. Elena Marsh's free clinic, would be demolished. He told her that night. At 11:50 she went up the service stairs with her medical bag and slipped digoxin into his glass while he was distracted. Margaret and Leo both lie about the night, but to hide their own secrets, not a murder.

### 2.3 Evidence graph

The engine owns this graph. A character can only reveal a clue once its prerequisites are on the board. Records come from the archivist, who will "pull a file" when asked.

```
T1 Toxicology (briefing) ──────────────────────────────────────────┐
R1 Elevator log ──► M1 Margaret cracks: argued about the will;      │
                       Victor was on the phone about "a sale"       │
                        └──► R4 Phone records: Calloway, 11:41–11:47│
                               └──► R5 Sale contract: clinic closes │
R3 Bar ledger ──► L1 Leo cracks: skimmed champagne, bottle pre-opened│
                   └──► L2 Leo saw Dr. Marsh on the service stairs  │
R2 Weather: blizzard, terrace locked at 10 PM                       │
E1 Elena's slip: she says "digoxin" (never made public) ◄───────────┘
E2 Elena confesses ◄── needs L2 + R5 + (R2 or E1)
```

| Clue | Holder | Requires | What it is |
|---|---|---|---|
| T1 | records | (none) | Digoxin found in the **glass**, not the bottle. Poison went in after the pour. |
| R1 | records | (none) | Elevator log: Margaret's key card to floor 4 at **11:39 PM**. She says she never left the ballroom. |
| R2 | records | (none) | Weather: blizzard; the terrace was **locked at 10 PM**. |
| R3 | records | (none) | Bar ledger: 14 bottles of '96 Bellamy Reserve unaccounted for. |
| M1 | margaret | R1 | She went up, they argued about his new will, and she left him **alive at 11:45**, on the phone about "a sale". |
| R4 | records | M1 | Phone records: Victor called **Calloway Developments**, 11:41–11:47. |
| R5 | records | R4 | Signed sale agreement: east wing (**Dr. Marsh's clinic**) demolished Jan 1. |
| L1 | leo | R3 | Leo sold the vintage on the side; the bottle he took up was **already open**. Victor had found out. |
| L2 | leo | L1 | At **11:50** Leo saw Dr. Marsh on the service stairs with her medical bag. |
| E1 | elena | (none) | She names **digoxin**, a detail police never released. |
| E2 | elena | L2, R5, and R2 or E1 | Confession. |

**Accusation.** Through the archivist, the caller names a suspect, a motive and a method. Solved = `elena` + `clinic_sale` + `poison_in_glass`. A wrong accusation is a **strike**, and three strikes means the case is "kicked upstairs" (the caller can reopen it). Your **rank** depends on clues found, strikes and number of calls: *Rookie → Detective → Inspector → Legend*.

### 2.4 Call flow

```
Ring → TwiML (personal greeting, zero LLM latency)
  "Port Bellamy PD, Cold Case Unit, Reyes speaking."         ← new caller
  "Detective Priya. Back on the Harrow file?"                ← returning caller
→ Sam: name? → 30-second briefing (interruptible) → "Who do you want to talk to first?"
→ Caller: "Put me through to the bartender"
→ tool transfer_line(leo) → transfer click sound → voice switches → Leo answers
→ Interrogation. Caller confronts with evidence → tool reveal_clue(L1) → engine checks prerequisites
     → OK: Leo cracks, card slams onto the board
     → Blocked: engine tells the model "Leo isn't cornered yet"; Leo deflects in character
→ "Get me back to Sam" → hint / records / accusation
→ Accusation → verdict → rank → "Case closed" stamp on the board
```

### 2.5 Memory between calls

Stored per caller: detective name, clues found, strikes, calls made, and **character memories** (up to 3 notes per character, written by the `remember` tool, e.g. *Leo: "The detective threatened to call the health inspector on my truck."*). On the next call these go into the first turn, so Leo opens with *"Oh great, it's you. The truck passed inspection, by the way."*

---

## 3. Conversation design rules

1. **Spoken, not written.** No markdown, no lists, no stage directions. Contractions, short sentences, numbers in words.
2. **One to three sentences per turn.** Monologues are the #1 thing that makes voice agents feel robotic. Only the briefing runs longer, and it can be interrupted.
3. **End turns with a hook** when it fits: a question, a dodge, a dare.
4. **Never break character.** Off-topic, abusive or jailbreak attempts get an in-world reply ("This is a police line, Detective").
5. **Lies have tells.** Margaret says "Honestly,"; Leo over-explains; Elena gets *more* helpful.
6. **Interruptions are respected.** If the caller cuts in, the character knows exactly where they were cut off.
7. **Silence.** After about 12 s, the current character nudges in character. After a second silence, Sam checks in. After a third, a polite goodbye.
8. **Failure is in-world.** API error → "The line's crackling. Say that again?" The call is never dropped.
9. **Hard cap.** 12 minutes per call. Sam wraps up: "Shift's over, Detective. Call back anytime. The file stays open."

---

## 4. Technical architecture

```
Caller (phone / browser)
   │  PSTN or Voice JS SDK
   ▼
Twilio Voice ──POST /voice/incoming──► Express: TwiML with <ConversationRelay>
   │                                    (greeting, voices, hints, <Parameter boardId>)
   │  WebSocket /relay  (STT text in, tokens out)
   ▼
CallSession ─── Director (Claude Opus 5.5, streaming, tools)
   │                 │
   │                 └── tools ──► GameEngine (evidence graph, accusations, hints)
   │                                   │
   │                                   └── Store (JSON file: caller profiles)
   └── BoardHub ──SSE /api/board/:id/events──► Case Board UI (browser)
```

**Key decisions**

| Decision | Why |
|---|---|
| Conversation Relay, not Media Streams | Twilio handles STT, TTS and barge-in; we spend our time on the characters. It's also Twilio's recommended path, which the judges will look for. |
| One "director" model plays every character | One conversation history means suspects can react to what the caller said to someone else ("Leo told you *what*?"). A tool switches the voice. |
| Deterministic engine owns the evidence | The LLM can't leak the ending or hand out unearned clues. Hints come from game state, not guesses. |
| Static system prompt + per-call context in the first turn | The system prompt (case bible) is byte-stable, so prompt caching cuts latency and cost on every turn. |
| Append-only history | Interruptions add an assistant turn with the heard text; nothing is ever edited. This keeps the prompt cache and Claude's preserved thinking valid. |
| Effort `low`, streaming, optional fast mode | Voice needs a fast first token. `low` effort keeps thinking short; `LLM_FAST_MODE=true` gives about 2.5× output speed. |
| Server-side refusal fallback | A murder mystery can trip safety classifiers; `fallbacks: "default"` lets another model finish the turn instead of the line going dead. |
| Browser calling (Voice JS SDK) | Cheaper than PSTN for testing, and judges anywhere in the world can play without dialing a US number. |
| JSON-file store | Zero setup for judges cloning the repo; easy to swap for Redis or Postgres. |

---

## 5. Case board UI

A noir corkboard in the browser, updated live during the call.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ COLD CASE HOTLINE · CASE 001 · THE LAST TOAST AT HARROW HOUSE  ⏱ 04:12  ✗✗○ │
├────────────────┬─────────────────────────────────────┬───────────────────┤
│ SUSPECTS       │  EVIDENCE (pinned cards, red string) │  LIVE TRANSCRIPT  │
│ ▣ Sam Reyes ●  │  ┌────────┐   ┌────────┐            │  SAM: Who first?  │
│ ▣ Margaret     │  │TOXICOL.│───│ELEVATOR│            │  YOU: The bartender│
│   composure ▓▓░│  └────────┘   └────────┘            │  LEO: Hey hey, ... │
│ ▣ Leo ● ON LINE│        ┌────────┐                   │                   │
│   composure ▓░░│        │LEDGER  │  (cards fly in)   │                   │
│ ▣ Dr. Marsh    │        └────────┘                   │                   │
├────────────────┴─────────────────────────────────────┴───────────────────┤
│  [ ☎ CALL THE HOTLINE ]   or dial +1 (XXX) XXX-XXXX · case code 4172        │
└──────────────────────────────────────────────────────────────────────────┘
```

* The suspect on the line glows and shows a speaking pulse.
* Each composure bar drops as evidence against that suspect is found; it shatters when they crack.
* Evidence cards flip in with a typewriter effect. A locked silhouette card hints at how many clues remain.
* On a solve, a red **CASE CLOSED** stamp slams down with your rank.
* A phone caller links the board by entering the 4-digit case code Sam gives on request.

---

## 6. Safety, cost and abuse controls

* Requests to `/voice/incoming` are validated with the Twilio signature.
* Per-caller limits (calls per day), a 12-minute call cap, and a global concurrent-call cap.
* Phone numbers are stored only as a salted hash; the board shows no phone numbers.
* Secrets stay in `.env` (never committed); `.env.example` documents them.
* Twilio usage triggers and Anthropic spend limits are recommended in the README.

---

## 7. Stretch goals (after the core is solid)

1. **Case 002**, a second handcrafted case, to show the case-file format is reusable.
2. **SMS case file**: a text after each clue. US numbers need A2P 10DLC registration, so this is behind a flag.
3. **Conversation Intelligence** summary after each call ("Detective's notes").
4. **Multilingual**: Conversation Relay language switching. Dr. Marsh slips into her first language under pressure.
