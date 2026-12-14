/** A case file: everything the engine and the director need to run one mystery. */

export type CharacterId = string;

export interface Voice {
  /** Twilio Conversation Relay TTS provider: Google | Amazon | ElevenLabs */
  ttsProvider: string;
  voice: string;
}

export interface Character {
  id: CharacterId;
  name: string;
  /** Short label for the board, e.g. "The widow". */
  role: string;
  voice: Voice;
  /** True for the hub character (archivist) who handles records, hints and accusations. */
  isHub?: boolean;
  /** Is this character a suspect who can be accused? */
  isSuspect: boolean;
  /** Character bible injected into the system prompt. */
  bible: string;
}

export interface Clue {
  id: string;
  title: string;
  /** Who can reveal it: a character id, or "records" (the hub pulls a file). */
  holder: CharacterId | "records";
  /** All of these must be found first... */
  requires?: string[];
  /** ...plus at least one of these (if present). */
  requiresAny?: string[];
  /** The fact as it appears on the case board. */
  summary: string;
  /** Guidance for the director on how/when this comes out in conversation. */
  revealWhen: string;
  /** Which suspect this clue puts pressure on (drives the composure bars). */
  implicates?: CharacterId;
  /** Revealed automatically at the start of every case. */
  startsKnown?: boolean;
  /** Hint the archivist gives when this is the best next lead. */
  hint: string;
}

export interface Solution {
  suspect: CharacterId;
  motive: string;
  method: string;
}

export interface CaseFile {
  id: string;
  number: string;
  title: string;
  /** Setting + what everyone knows. Read by the director. */
  publicBriefing: string;
  /** The real story. Only the director knows it; never spoken outright. */
  truth: string;
  characters: Character[];
  clues: Clue[];
  motives: { id: string; label: string }[];
  methods: { id: string; label: string }[];
  solution: Solution;
  /** Order in which the archivist suggests leads when the caller asks for a hint. */
  hintOrder: string[];
  /** Words to boost speech recognition (names, places). */
  transcriptionHints: string[];
}
