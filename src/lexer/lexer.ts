import type { TerminalDef } from "../grammar/types.js";

/**
 * TokenSet at a given input position: maps terminal index → right extent.
 * Value of -1 means no match for that terminal type.
 * Uses Int32Array for O(1) lookups.
 */
export type TokenSet = Int32Array;

export const EOF_TERMINAL = -2;

/**
 * Multi-token lexer: returns ALL matching tokens at each position.
 * The parser chooses which token to use based on PEG context.
 * Per paper Section 4.1.
 */
export class Lexer {
  private cache: (TokenSet | null)[];
  private patterns: { regex: RegExp; index: number }[];
  readonly terminalCount: number;

  constructor(
    private terminals: TerminalDef[],
    private input: string,
  ) {
    this.terminalCount = terminals.length;
    this.cache = Array.from<TokenSet | null>({ length: input.length + 1 }).fill(null);
    this.patterns = terminals.map((t, i) => ({
      regex: ensureSticky(t.pattern),
      index: i,
    }));
  }

  /** Get token set at position i: maps each terminal to its right extent (-1 if no match) */
  tokensAt(pos: number): TokenSet {
    if (pos < 0 || pos > this.input.length) {
      return new Int32Array(this.terminalCount).fill(-1);
    }

    let cached = this.cache[pos];
    if (cached) return cached;

    cached = this.scan(pos);
    this.cache[pos] = cached;
    return cached;
  }

  private scan(pos: number): TokenSet {
    const result = new Int32Array(this.terminalCount).fill(-1);

    for (const { regex, index } of this.patterns) {
      regex.lastIndex = pos;
      const match = regex.exec(this.input);
      if (match && match.index === pos) {
        result[index] = pos + match[0].length;
      }
    }

    return result;
  }

  /** Get the input string */
  getInput(): string {
    return this.input;
  }

  /** Get input length */
  get length(): number {
    return this.input.length;
  }

  /** Get substring of input */
  substring(start: number, end: number): string {
    return this.input.substring(start, end);
  }
}

function ensureSticky(re: RegExp): RegExp {
  if (re.sticky) return re;
  // Clone with sticky flag added
  const flags = re.flags.includes("y") ? re.flags : re.flags + "y";
  return new RegExp(re.source, flags);
}
