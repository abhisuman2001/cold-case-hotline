/**
 * Streaming cleanup for text-to-speech. Drops things that should never be read aloud:
 * markdown symbols and stage directions like *sighs* or [pause], even when they arrive
 * split across several streamed chunks.
 */
export class SpeechFilter {
  private skipUntil: string | null = null;
  private skipped = "";
  private atStart = true;

  push(chunk: string): string {
    let out = "";
    for (const ch of chunk) {
      if (this.skipUntil) {
        if (ch === this.skipUntil) {
          this.skipUntil = null;
          this.skipped = "";
          continue;
        }
        this.skipped += ch;
        // A lone '*' or '[' that never closes: give the text back rather than swallow a sentence.
        if (this.skipped.length > 60) {
          out += this.skipped;
          this.skipUntil = null;
          this.skipped = "";
        }
        continue;
      }
      if (ch === "*") { this.skipUntil = "*"; continue; }
      if (ch === "[") { this.skipUntil = "]"; continue; }
      if (ch === "#" || ch === "`" || ch === "_") continue;
      // Collapse whitespace left behind by removed directions; no leading spaces.
      if (/\s/.test(ch)) {
        if (this.atStart || out.endsWith(" ")) continue;
        out += " ";
        continue;
      }
      this.atStart = false;
      out += ch;
    }
    return out;
  }

  /** Call at the end of a reply. */
  flush(): string {
    this.skipUntil = null;
    this.skipped = "";
    this.atStart = true;
    return "";
  }
}
