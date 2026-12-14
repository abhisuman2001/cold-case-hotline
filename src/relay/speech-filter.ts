/**
 * Streaming cleanup for text-to-speech. Drops things that should never be read aloud:
 * markdown symbols and stage directions like *sighs* or [pause], even when they arrive
 * split across several streamed chunks.
 */
export class SpeechFilter {
  private closer: string | null = null;
  private held = "";
  private lastWasSpace = true; // true at the start of a reply: no leading spaces

  push(chunk: string): string {
    let out = "";
    for (const ch of chunk) {
      if (this.closer) {
        if (ch === this.closer) {
          this.closer = null;
          this.held = "";
          continue;
        }
        this.held += ch;
        // A lone '*' or '[' that never closes: give the text back rather than swallow a sentence.
        if (this.held.length > 60) {
          out += this.emit(this.held);
          this.closer = null;
          this.held = "";
        }
        continue;
      }
      if (ch === "*") this.closer = "*";
      else if (ch === "[") this.closer = "]";
      else if (ch !== "#" && ch !== "`" && ch !== "_") out += this.emit(ch);
    }
    return out;
  }

  /** End of a reply: discard any unclosed direction and reset. */
  reset(): void {
    this.closer = null;
    this.held = "";
    this.lastWasSpace = true;
  }

  private emit(text: string): string {
    let out = "";
    for (const ch of text) {
      const space = /\s/.test(ch);
      if (space && this.lastWasSpace) continue;
      out += space ? " " : ch;
      this.lastWasSpace = space;
    }
    return out;
  }
}
