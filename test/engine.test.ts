import assert from "node:assert/strict";
import { test } from "node:test";
import { harrowHouse } from "../src/game/cases/harrow-house";
import { GameEngine, rankFor } from "../src/game/engine";
import { buildTools, runTool } from "../src/game/tools";
import type { DetectiveProfile } from "../src/store/store";

function freshProfile(): DetectiveProfile {
  return {
    id: "test",
    caseId: harrowHouse.id,
    caseCode: "1234",
    foundClues: [],
    strikes: 0,
    calls: 1,
    solved: false,
    closedUnsolved: false,
    memories: {},
    callsToday: { date: "2026-12-13", count: 1 },
  };
}

const engine = () => new GameEngine(harrowHouse, freshProfile());

test("toxicology is known from the start", () => {
  assert.ok(engine().has("T1"));
});

test("case file is internally consistent", () => {
  const ids = new Set(harrowHouse.clues.map((c) => c.id));
  const chars = new Set(harrowHouse.characters.map((c) => c.id));
  for (const c of harrowHouse.clues) {
    for (const r of [...(c.requires ?? []), ...(c.requiresAny ?? [])]) assert.ok(ids.has(r), `${c.id} requires unknown ${r}`);
    assert.ok(c.holder === "records" || chars.has(c.holder), `${c.id} has unknown holder`);
    if (c.implicates) assert.ok(chars.has(c.implicates));
  }
  for (const id of harrowHouse.hintOrder) assert.ok(ids.has(id), `hintOrder has unknown ${id}`);
  assert.ok(chars.has(harrowHouse.solution.suspect));
});

test("records only come from the archivist", () => {
  const e = engine();
  e.transfer("leo");
  const r = e.revealClue("R3");
  assert.equal(r.ok, false);
  e.transfer("dispatcher");
  assert.equal(e.revealClue("R3").ok, true);
});

test("suspects don't crack before they're confronted", () => {
  const e = engine();
  e.transfer("leo");
  assert.equal(e.revealClue("L1").ok, false, "no ledger yet");
  e.transfer("dispatcher");
  e.revealClue("R3");
  e.transfer("leo");
  assert.equal(e.revealClue("L2").ok, false, "racket not admitted yet");
  assert.equal(e.revealClue("L1").ok, true);
  assert.equal(e.revealClue("L2").ok, true);
  assert.equal(e.cracked("leo"), true);
});

test("Elena's confession needs witness, motive and (terrace lie OR slip)", () => {
  const e = engine();
  e.transfer("dispatcher");
  for (const id of ["R1", "R3"]) assert.ok(e.revealClue(id).ok);
  e.transfer("margaret");
  assert.ok(e.revealClue("M1").ok);
  e.transfer("dispatcher");
  assert.ok(e.revealClue("R4").ok);
  assert.ok(e.revealClue("R5").ok);
  e.transfer("leo");
  assert.ok(e.revealClue("L1").ok);
  assert.ok(e.revealClue("L2").ok);
  e.transfer("elena");
  assert.equal(e.revealClue("E2").ok, false, "needs R2 or E1");
  assert.ok(e.revealClue("E1").ok);
  assert.ok(e.revealClue("E2").ok);
});

test("accusations: weak case, strikes, solve", () => {
  const e = engine();
  assert.equal(e.accuse("elena", "will_inheritance", "poison_in_glass").outcome, "right_suspect_weak_case");
  assert.equal(e.profile.strikes, 0);
  const wrong = e.accuse("leo", "champagne_racket", "poison_in_bottle");
  assert.equal(wrong.outcome, "wrong_suspect");
  assert.equal(e.profile.strikes, 1);
  const solved = e.accuse("elena", "clinic_sale", "poison_in_glass");
  assert.equal(solved.outcome, "solved");
  assert.equal(e.profile.solved, true);
});

test("three strikes closes the case; reopen resets it", () => {
  const e = engine();
  e.accuse("leo", "unknown", "unknown");
  e.accuse("margaret", "unknown", "unknown");
  assert.equal(e.accuse("leo", "unknown", "unknown").outcome, "case_closed_unsolved");
  assert.equal(e.accuse("elena", "clinic_sale", "poison_in_glass").outcome, "case_closed_unsolved");
  e.reopen();
  assert.equal(e.profile.strikes, 0);
  assert.deepEqual(e.profile.foundClues, ["T1"]);
});

test("hint follows the evidence path", () => {
  const e = engine();
  assert.match(e.hint(), /elevator/i);
  e.transfer("dispatcher");
  e.revealClue("R1");
  assert.match(e.hint(), /Margaret/);
});

test("ranks", () => {
  assert.equal(rankFor(100), "Legend");
  assert.equal(rankFor(60), "Inspector");
  assert.equal(rankFor(35), "Detective");
  assert.equal(rankFor(5), "Rookie");
});

test("tools: validation, hub-only actions, effects", () => {
  const e = engine();
  assert.equal(buildTools(harrowHouse).length, 8);
  assert.equal(runTool(e, "reveal_clue", { wrong: 1 }).isError, true);
  e.transfer("leo");
  assert.equal(runTool(e, "get_hint", {}).isError, true, "suspects can't give hints");
  const t = runTool(e, "transfer_line", { to: "dispatcher" });
  assert.deepEqual(t.effects[0], { kind: "transfer", to: "dispatcher" });
  const r = runTool(e, "reveal_clue", { clue_id: "R1" });
  assert.match(r.content, /^ALLOWED/);
  assert.ok(r.effects.some((x) => x.kind === "clue"));
  assert.match(runTool(e, "reveal_clue", { clue_id: "E2" }).content, /^NOT ALLOWED/);
});

test("memories are capped at three per character", () => {
  const e = engine();
  for (let i = 0; i < 5; i++) e.remember("leo", `note ${i}`);
  assert.deepEqual(e.profile.memories.leo, ["note 2", "note 3", "note 4"]);
});
