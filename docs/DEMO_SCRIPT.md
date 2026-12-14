# Demo video script (target 2:45, hard limit 3:00)

Rules from the hackathon: **show a live call working in the first 10–15 seconds**, script it, cut dead air, no copyrighted music, public on YouTube.

**Setup.** Screen-record the case board at 1440×900 with a browser call, so judges hear both sides and watch the board react. Use headphones (no echo) and record at least five full runs, then keep the best one. If you use music, make it royalty-free or your own. Run with `LLM_FAST_MODE=true` for the recording.

| Time | On screen | Audio |
|---|---|---|
| **0:00–0:12** | Board. Click **Call the hotline**. Live dot pulses. | Ring → **Sam:** *"Port Bellamy Police, Cold Case Unit…"* → **You:** "Call me Priya." Sam starts the briefing. |
| 0:12–0:22 | Title card over the board: **Cold Case Hotline**. *Interrogate AI suspects. Crack a cold case. Over the phone.* | Sam's briefing continues underneath, ducked. |
| 0:22–0:45 | Evidence card **Bar ledger** slams in; Leo's composure drops. | "Pull the bar's inventory." Sam reads it. "Put me through to the bartender." **Transfer click**, then **Leo's different voice** picks up. |
| 0:45–1:10 | Leo's card glows **ON THE LINE**. | Confront Leo. **Interrupt him mid-sentence** (show that barge-in works). He cracks → **L1**, then **L2**: "Dr. Marsh… on the service stairs." |
| 1:10–1:30 | Quick cuts (jump-cut, keep it moving) | Margaret: *"Honestly, I never left the ballroom."* → elevator log → she cracks. Sam: phone records → sale contract. |
| 1:30–1:55 | Elena on the line, calm voice | Ask how Victor died → she says **"digoxin"**. Pause. "Doctor, nobody ever made that public." Silence… her quiet confession. |
| 1:55–2:15 | **CASE CLOSED** stamp slams down, rank appears | Back to Sam: "It was Dr. Marsh, to save her clinic, poison in the glass." Sam: "…Rank: Inspector." |
| 2:15–2:30 | Second phone call, cut in | Call again: Sam: *"Detective Priya, back already?"* Leo: *"Oh great, it's you."* (**memory between calls**) |
| 2:30–2:50 | Architecture diagram (README mermaid, exported) | Voice-over: "Conversation Relay handles speech and barge-in. Claude plays every character and switches voices mid-call. A game engine decides what each suspect is allowed to reveal, so the mystery can't be spoiled. Your progress and their grudges persist between calls." |
| 2:50–2:58 | Phone number + URL on screen | "Call the hotline. The file's still open." |

**Tips**
* Practise the run in text first (`npm run play`) so you know the exact lines that crack each suspect.
* Keep your own lines short; judges watch the characters, not you.
* Captions: burn in subtitles. Many judges watch muted.
* Your team or personal story goes in the written description, not the video.
