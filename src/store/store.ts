import { createHash, randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config } from "../config";

/** Everything we remember about one caller between calls. */
export interface DetectiveProfile {
  id: string;
  name?: string;
  caseId: string;
  /** 4-digit code a phone caller can type into the case board. */
  caseCode: string;
  foundClues: string[];
  strikes: number;
  calls: number;
  solved: boolean;
  closedUnsolved: boolean;
  rank?: string;
  /** Per-character notes about the detective, e.g. leo: ["threatened to call the health inspector"]. */
  memories: Record<string, string[]>;
  lastCallAt?: string;
  callsToday: { date: string; count: number };
}

export function hashCaller(rawCallerId: string): string {
  return createHash("sha256").update(config.callerHashSalt + ":" + rawCallerId).digest("hex").slice(0, 24);
}

class ProfileStore {
  private file: string;
  private profiles = new Map<string, DetectiveProfile>();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(dir: string) {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, "profiles.json");
    if (existsSync(this.file)) {
      const raw = JSON.parse(readFileSync(this.file, "utf8")) as DetectiveProfile[];
      for (const p of raw) this.profiles.set(p.id, p);
    }
  }

  get(id: string): DetectiveProfile | undefined {
    return this.profiles.get(id);
  }

  getOrCreate(id: string, caseId: string): DetectiveProfile {
    let p = this.profiles.get(id);
    if (!p) {
      p = {
        id,
        caseId,
        caseCode: this.newCaseCode(),
        foundClues: [],
        strikes: 0,
        calls: 0,
        solved: false,
        closedUnsolved: false,
        memories: {},
        callsToday: { date: today(), count: 0 },
      };
      this.profiles.set(id, p);
      this.save();
    }
    return p;
  }

  findByCaseCode(code: string): DetectiveProfile | undefined {
    for (const p of this.profiles.values()) if (p.caseCode === code) return p;
    return undefined;
  }

  /** Counts a new call; returns false if the caller is over today's limit. */
  registerCall(p: DetectiveProfile): boolean {
    if (p.callsToday.date !== today()) p.callsToday = { date: today(), count: 0 };
    if (p.callsToday.count >= config.limits.maxCallsPerCallerPerDay) return false;
    p.callsToday.count++;
    p.calls++;
    p.lastCallAt = new Date().toISOString();
    this.save();
    return true;
  }

  /** Debounced atomic write: never leaves a half-written file. */
  save(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      const tmp = this.file + ".tmp";
      writeFileSync(tmp, JSON.stringify([...this.profiles.values()], null, 2));
      renameSync(tmp, this.file);
    }, 250);
  }

  private newCaseCode(): string {
    for (;;) {
      const code = String(randomInt(1000, 10000));
      if (!this.findByCaseCode(code)) return code;
    }
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export const store = new ProfileStore(config.dataDir);
export type { ProfileStore };
