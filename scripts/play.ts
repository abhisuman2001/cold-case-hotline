/**
 * Play the case in your terminal, as text: same director, same engine, same prompts as a
 * real call, with no Twilio minutes spent. Use it to tune characters before calling.
 *
 *   npm run play              # new detective
 *   npm run play -- --fresh   # wipe the local test profile first
 *
 * Commands: /state, /hint, /quit
 */
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { harrowHouse } from "../src/game/cases/harrow-house";
import { GameEngine } from "../src/game/engine";
import { buildTools } from "../src/game/tools";
import { Director } from "../src/llm/director";
import { buildCallContext, buildGreeting, buildSystemPrompt } from "../src/llm/prompt";
import { SpeechFilter } from "../src/relay/speech-filter";
import { hashCaller, store } from "../src/store/store";

process.env.DEBUG_DIRECTOR ??= "true";
const cf = harrowHouse;
const id = hashCaller("terminal-player");
const profile = store.getOrCreate(id, cf.id);
if (process.argv.includes("--fresh")) {
  Object.assign(profile, { name: undefined, foundClues: [], strikes: 0, calls: 0, solved: false, closedUnsolved: false, rank: undefined, memories: {} });
}
store.registerCall(profile);

const engine = new GameEngine(cf, profile, () => store.save());
const greeting = buildGreeting(profile);
const director = new Director(engine, buildSystemPrompt(cf), buildTools(cf), buildCallContext(cf, profile, greeting), greeting);

const color = (id: string) => ({ dispatcher: "\x1b[36m", margaret: "\x1b[35m", leo: "\x1b[33m", elena: "\x1b[32m" })[id] ?? "\x1b[37m";
const label = () => `${color(engine.activeSpeaker)}${engine.character(engine.activeSpeaker)?.name.toUpperCase()}:\x1b[0m `;

console.log(`\n\x1b[1mCOLD CASE HOTLINE: Case ${cf.number}, ${cf.title}\x1b[0m  (case code ${profile.caseCode})\n`);
console.log(label() + greeting + "\n");

const rl = readline.createInterface({ input: stdin, output: stdout });
for (;;) {
  const said = (await rl.question("\x1b[1mYOU:\x1b[0m ")).trim();
  if (!said) continue;
  if (said === "/quit") break;
  if (said === "/state") { console.log(JSON.stringify(engine.snapshot(), null, 2)); continue; }
  if (said === "/hint") { console.log(`(engine hint) ${engine.hint()}`); continue; }

  const filter = new SpeechFilter();
  let started = false;
  const t0 = Date.now();
  let firstToken = 0;
  const result = await director.respond(said, {
    onText: (d) => {
      const clean = filter.push(d);
      if (!clean) return;
      if (!firstToken) firstToken = Date.now() - t0;
      if (!started) { stdout.write(label()); started = true; }
      stdout.write(clean);
    },
    onEffects: (effects) => {
      for (const e of effects) {
        if (e.kind === "transfer") { stdout.write("\n\x1b[2m  *click* ring... *click*\x1b[0m\n"); started = false; filter.reset(); }
        if (e.kind === "clue") stdout.write(`\n\x1b[1;31m  [EVIDENCE PINNED: ${engine.clue(e.clueId)?.title}]\x1b[0m\n`);
      }
    },
  });
  console.log(`\n\x1b[2m  (${result.status}, first word ${firstToken} ms)\x1b[0m\n`);
  if (result.status === "failed") console.error(result.error);
  if (result.status === "ended") break;
}
rl.close();
store.save();
setTimeout(() => process.exit(0), 400);
