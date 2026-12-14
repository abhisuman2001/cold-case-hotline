/**
 * Synthesizes the "line transfer" sound played when the call is patched to another
 * character: a switchboard click, one ring of a classic ringback tone, and a pickup click.
 * Generated from scratch, so no copyright concerns. Run: npm run sounds
 */
import { writeFileSync } from "node:fs";

const RATE = 8000; // telephone audio
const samples: number[] = [];

function silence(sec: number) {
  for (let i = 0; i < sec * RATE; i++) samples.push(0);
}
function click(sec: number, gain: number) {
  for (let i = 0; i < sec * RATE; i++) {
    const decay = Math.exp(-i / (RATE * 0.006));
    samples.push((Math.random() * 2 - 1) * gain * decay);
  }
}
/** 440 Hz + 480 Hz: the North American ringback tone. */
function ring(sec: number, gain: number) {
  const n = sec * RATE;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, i / (RATE * 0.02), (n - i) / (RATE * 0.02));
    samples.push(((Math.sin(2 * Math.PI * 440 * t) + Math.sin(2 * Math.PI * 480 * t)) / 2) * gain * env);
  }
}

click(0.05, 0.6);
silence(0.18);
ring(0.55, 0.35);
silence(0.22);
click(0.04, 0.5);
silence(0.08);

const data = Buffer.alloc(samples.length * 2);
samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));

const header = Buffer.alloc(44);
header.write("RIFF", 0);
header.writeUInt32LE(36 + data.length, 4);
header.write("WAVE", 8);
header.write("fmt ", 12);
header.writeUInt32LE(16, 16); // PCM chunk size
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write("data", 36);
header.writeUInt32LE(data.length, 40);

writeFileSync("public/sounds/transfer.wav", Buffer.concat([header, data]));
console.log(`public/sounds/transfer.wav: ${(samples.length / RATE).toFixed(2)} s`);
