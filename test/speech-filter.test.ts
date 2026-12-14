import assert from "node:assert/strict";
import { test } from "node:test";
import { SpeechFilter } from "../src/relay/speech-filter";

const run = (chunks: string[]) => {
  const f = new SpeechFilter();
  return chunks.map((c) => f.push(c)).join("");
};

test("strips stage directions split across chunks", () => {
  assert.equal(run(["Well. *sig", "hs heavily* Fine, ", "Detective."]), "Well. Fine, Detective.");
  assert.equal(run(["[pause] ", "Look, look, look."]), "Look, look, look.");
});

test("drops markdown symbols", () => {
  assert.equal(run(["## **Honestly**, I was ", "in the _ballroom_."]), "Honestly, I was in the ballroom.");
});

test("collapses whitespace and trims leading space", () => {
  assert.equal(run(["  Hello", "   there\n\nDetective"]), "Hello there Detective");
});

test("a lone unclosed asterisk doesn't swallow the sentence", () => {
  const text = "* " + "This sentence is long enough that it must be spoken anyway, really.";
  const out = run([text]);
  assert.ok(out.includes("must be spoken"), out);
});
