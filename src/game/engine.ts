import type { DetectiveProfile } from "../store/store";
import type { CaseFile, Character, CharacterId, Clue } from "./types";

export const MAX_STRIKES = 3;
const MAX_MEMORIES_PER_CHARACTER = 3;

export type RevealResult =
  | { ok: true; clue: Clue; alreadyFound: boolean }
  | { ok: false; reason: string };

export type AccusationResult =
  | { outcome: "solved"; rank: string; score: number }
  | { outcome: "right_suspect_weak_case"; wrong: ("motive" | "method")[] }
  | { outcome: "wrong_suspect"; strikes: number; strikesLeft: number }
  | { outcome: "case_closed_unsolved"; strikes: number }
  | { outcome: "already_solved"; rank: string }
  | { outcome: "invalid"; reason: string };

export interface BoardSnapshot {
  caseNumber: string;
  caseTitle: string;
  caseCode: string;
  detectiveName: string | null;
  activeSpeaker: CharacterId;
  strikes: number;
  maxStrikes: number;
  solved: boolean;
  closedUnsolved: boolean;
  rank: string | null;
  totalClues: number;
  characters: {
    id: string;
    name: string;
    role: string;
    isSuspect: boolean;
    composure: number;
    cracked: boolean;
  }[];
  clues: { id: string; title: string; summary: string; holder: string }[];
}

/**
 * Deterministic game rules. The LLM proposes ("Leo reveals L1"); the engine decides.
 * This is what keeps the mystery fair: no clue comes out before it's earned.
 */
export class GameEngine {
  activeSpeaker: CharacterId;

  constructor(
    readonly caseFile: CaseFile,
    readonly profile: DetectiveProfile,
    private readonly onChange: () => void = () => {},
  ) {
    this.activeSpeaker = this.hub.id;
    for (const c of caseFile.clues) {
      if (c.startsKnown && !profile.foundClues.includes(c.id)) profile.foundClues.push(c.id);
    }
  }

  get hub(): Character {
    const hub = this.caseFile.characters.find((c) => c.isHub);
    if (!hub) throw new Error(`case ${this.caseFile.id} has no hub character`);
    return hub;
  }

  character(id: string): Character | undefined {
    return this.caseFile.characters.find((c) => c.id === id);
  }

  clue(id: string): Clue | undefined {
    return this.caseFile.clues.find((c) => c.id === id);
  }

  has(clueId: string): boolean {
    return this.profile.foundClues.includes(clueId);
  }

  /** Clue ids this clue still needs before it can be revealed. Empty = unlocked. */
  missingPrereqs(clue: Clue): string[] {
    const missing = (clue.requires ?? []).filter((id) => !this.has(id));
    if (clue.requiresAny?.length && !clue.requiresAny.some((id) => this.has(id))) {
      missing.push(clue.requiresAny.join(" or "));
    }
    return missing;
  }

  transfer(to: CharacterId): Character | null {
    const c = this.character(to);
    if (!c) return null;
    this.activeSpeaker = c.id;
    this.onChange();
    return c;
  }

  revealClue(clueId: string): RevealResult {
    const clue = this.clue(clueId);
    if (!clue) return { ok: false, reason: `No clue with id ${clueId}.` };
    if (this.has(clue.id)) return { ok: true, clue, alreadyFound: true };

    const speaker = this.character(this.activeSpeaker);
    const holderOk =
      clue.holder === "records" ? speaker?.isHub === true : clue.holder === this.activeSpeaker;
    if (!holderOk) {
      const who = clue.holder === "records" ? "the archivist (records)" : this.character(clue.holder)?.name;
      return { ok: false, reason: `${speaker?.name ?? "This character"} can't reveal that; only ${who} can.` };
    }

    const missing = this.missingPrereqs(clue);
    if (missing.length) {
      return {
        ok: false,
        reason:
          clue.holder === "records"
            ? `That file isn't available yet. The detective has no grounds to request it (needs: ${missing.join(", ")}).`
            : `${speaker?.name} is not cornered yet and will NOT reveal this. Deflect in character; do not hint at the secret (needs: ${missing.join(", ")}).`,
      };
    }

    this.profile.foundClues.push(clue.id);
    this.onChange();
    return { ok: true, clue, alreadyFound: false };
  }

  /** Best next lead, in the case's hint order, whose prerequisites are met. */
  hint(): string {
    if (this.profile.solved) return "The case is solved. Nothing left but the paperwork.";
    const next = this.caseFile.hintOrder
      .map((id) => this.clue(id))
      .find((c): c is Clue => !!c && !this.has(c.id) && this.missingPrereqs(c).length === 0);
    if (next) return next.hint;
    return "You have everything you need. Make your accusation: who, why, and how.";
  }

  /** 1 = calm, 0 = cornered. Drops as clues implicating this character are found. */
  composure(id: CharacterId): number {
    const relevant = this.caseFile.clues.filter((c) => c.implicates === id);
    if (!relevant.length) return 1;
    const found = relevant.filter((c) => this.has(c.id)).length;
    return Math.round((1 - found / relevant.length) * 100) / 100;
  }

  /** A suspect has cracked once any clue they personally hold is out. */
  cracked(id: CharacterId): boolean {
    return this.caseFile.clues.some((c) => c.holder === id && c.requires?.length && this.has(c.id));
  }

  accuse(suspect: string, motive: string, method: string): AccusationResult {
    const cf = this.caseFile;
    if (this.profile.solved) return { outcome: "already_solved", rank: this.profile.rank ?? "Detective" };
    if (this.profile.closedUnsolved) return { outcome: "case_closed_unsolved", strikes: this.profile.strikes };
    if (!this.character(suspect)?.isSuspect) return { outcome: "invalid", reason: `${suspect} is not a suspect.` };
    if (!cf.motives.some((m) => m.id === motive)) return { outcome: "invalid", reason: `Unknown motive ${motive}.` };
    if (!cf.methods.some((m) => m.id === method)) return { outcome: "invalid", reason: `Unknown method ${method}.` };

    if (suspect === cf.solution.suspect) {
      const wrong: ("motive" | "method")[] = [];
      if (motive !== cf.solution.motive) wrong.push("motive");
      if (method !== cf.solution.method) wrong.push("method");
      if (wrong.length) return { outcome: "right_suspect_weak_case", wrong };

      const score = this.score();
      this.profile.solved = true;
      this.profile.rank = rankFor(score);
      this.onChange();
      return { outcome: "solved", rank: this.profile.rank, score };
    }

    this.profile.strikes++;
    if (this.profile.strikes >= MAX_STRIKES) {
      this.profile.closedUnsolved = true;
      this.onChange();
      return { outcome: "case_closed_unsolved", strikes: this.profile.strikes };
    }
    this.onChange();
    return { outcome: "wrong_suspect", strikes: this.profile.strikes, strikesLeft: MAX_STRIKES - this.profile.strikes };
  }

  /** Wipe progress (keeps name and character memories, so suspects still remember you). */
  reopen(): void {
    this.profile.foundClues = this.caseFile.clues.filter((c) => c.startsKnown).map((c) => c.id);
    this.profile.strikes = 0;
    this.profile.solved = false;
    this.profile.closedUnsolved = false;
    this.profile.rank = undefined;
    this.profile.calls = 1;
    this.onChange();
  }

  score(): number {
    const earnable = this.caseFile.clues.filter((c) => !c.startsKnown);
    const found = earnable.filter((c) => this.has(c.id)).length;
    const raw = (found / earnable.length) * 100 - this.profile.strikes * 15 - Math.max(0, this.profile.calls - 1) * 5;
    return Math.max(0, Math.round(raw));
  }

  setName(name: string): void {
    this.profile.name = name.trim().slice(0, 40);
    this.onChange();
  }

  remember(characterId: string, note: string): boolean {
    if (!this.character(characterId)) return false;
    const list = (this.profile.memories[characterId] ??= []);
    list.push(note.trim().slice(0, 160));
    while (list.length > MAX_MEMORIES_PER_CHARACTER) list.shift();
    this.onChange();
    return true;
  }

  snapshot(): BoardSnapshot {
    const cf = this.caseFile;
    return {
      caseNumber: cf.number,
      caseTitle: cf.title,
      caseCode: this.profile.caseCode,
      detectiveName: this.profile.name ?? null,
      activeSpeaker: this.activeSpeaker,
      strikes: this.profile.strikes,
      maxStrikes: MAX_STRIKES,
      solved: this.profile.solved,
      closedUnsolved: this.profile.closedUnsolved,
      rank: this.profile.rank ?? null,
      totalClues: cf.clues.length,
      characters: cf.characters.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        isSuspect: c.isSuspect,
        composure: this.composure(c.id),
        cracked: this.cracked(c.id),
      })),
      clues: cf.clues
        .filter((c) => this.has(c.id))
        .map((c) => ({ id: c.id, title: c.title, summary: c.summary, holder: c.holder })),
    };
  }
}

export function rankFor(score: number): string {
  if (score >= 80) return "Legend";
  if (score >= 55) return "Inspector";
  if (score >= 30) return "Detective";
  return "Rookie";
}
