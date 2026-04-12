import type { Expr, Rule, Grammar } from "../grammar/types.js";

/**
 * Hand-written recursive descent parser for PEG grammar text syntax.
 *
 * Grammar syntax:
 *   Grammar  <- Rule+
 *   Rule     <- Ident '<-' Expr ';'?
 *   Expr     <- Sequence ('/' Sequence)*    (ordered choice)
 *             | Sequence ('|' Sequence)*    (unordered choice)
 *   Sequence <- Prefix+
 *   Prefix   <- '&' Suffix | '!' Suffix | Suffix
 *   Suffix   <- Atom '?' | Atom '*' | Atom '+' | Atom
 *   Atom     <- Ident | StringLit | CharClass | '(' Expr ')' | '.'
 */
export function parseGrammar(input: string): Grammar {
  const p = new PegParser(input);
  const rules = p.parseGrammar();
  if (rules.length === 0) {
    throw new Error("Empty grammar");
  }
  return {
    start: rules[0].name,
    rules,
  };
}

class PegParser {
  private pos = 0;
  private input: string;

  constructor(input: string) {
    this.input = input;
  }

  parseGrammar(): Rule[] {
    const rules: Rule[] = [];
    this.skipWs();
    while (this.pos < this.input.length) {
      rules.push(this.parseRule());
      this.skipWs();
    }
    return rules;
  }

  private parseRule(): Rule {
    const name = this.parseIdent();
    this.skipWs();
    this.expect("<-");
    this.skipWs();
    const expr = this.parseExpr();
    this.skipWs();
    if (this.peek() === ";") this.advance();
    this.skipWs();
    return { name, expr };
  }

  private parseExpr(): Expr {
    const first = this.parseSequence();
    this.skipWs();

    if (this.peek() === "/") {
      // Ordered choice
      const alts: Expr[] = [first];
      while (this.peek() === "/") {
        this.advance();
        this.skipWs();
        alts.push(this.parseSequence());
        this.skipWs();
      }
      return alts.length === 1 ? alts[0] : { type: "orderedChoice", alts };
    }

    if (this.peek() === "|") {
      // Unordered choice
      const alts: Expr[] = [first];
      while (this.peek() === "|") {
        this.advance();
        this.skipWs();
        alts.push(this.parseSequence());
        this.skipWs();
      }
      return alts.length === 1 ? alts[0] : { type: "unorderedChoice", alts };
    }

    return first;
  }

  private parseSequence(): Expr {
    const exprs: Expr[] = [];
    this.skipWs();

    while (this.pos < this.input.length) {
      const c = this.peek();
      // Stop at choice operators, closing paren, semicolon, or EOF
      if (c === "/" || c === "|" || c === ")" || c === ";" || c === undefined) break;
      // Also stop at <- which starts a new rule
      if (this.input.substring(this.pos, this.pos + 2) === "<-") break;
      // Lookahead: if current is an identifier followed by '<-', it's a new rule
      if (this.isAtRuleStart()) break;

      exprs.push(this.parsePrefix());
      this.skipWs();
    }

    if (exprs.length === 0) return { type: "empty" };
    if (exprs.length === 1) return exprs[0];
    return { type: "seq", exprs };
  }

  private parsePrefix(): Expr {
    const c = this.peek();
    if (c === "&") {
      this.advance();
      this.skipWs();
      return { type: "posLookahead", expr: this.parseSuffix() };
    }
    if (c === "!") {
      this.advance();
      this.skipWs();
      return { type: "negLookahead", expr: this.parseSuffix() };
    }
    return this.parseSuffix();
  }

  private parseSuffix(): Expr {
    const atom = this.parseAtom();
    const c = this.peek();
    if (c === "?") {
      this.advance();
      return { type: "optional", expr: atom };
    }
    if (c === "*") {
      this.advance();
      return { type: "zeroOrMore", expr: atom };
    }
    if (c === "+") {
      this.advance();
      return { type: "oneOrMore", expr: atom };
    }
    return atom;
  }

  private parseAtom(): Expr {
    this.skipWs();
    const c = this.peek();

    if (c === "'") {
      return this.parseSingleQuoteString();
    }
    if (c === '"') {
      return this.parseDoubleQuoteString();
    }
    if (c === "[") {
      return this.parseCharClass();
    }
    if (c === "(") {
      this.advance();
      this.skipWs();
      const expr = this.parseExpr();
      this.skipWs();
      this.expect(")");
      return expr;
    }
    if (c === ".") {
      this.advance();
      return { type: "any" };
    }

    // Must be an identifier (nonterminal reference)
    const name = this.parseIdent();
    return { type: "nt", name };
  }

  private parseSingleQuoteString(): Expr {
    this.expect("'");
    let value = "";
    while (this.pos < this.input.length && this.peek() !== "'") {
      if (this.peek() === "\\") {
        this.advance();
        value += this.parseEscape();
      } else {
        value += this.peek();
        this.advance();
      }
    }
    this.expect("'");
    return { type: "literal", value };
  }

  private parseDoubleQuoteString(): Expr {
    this.expect('"');
    let value = "";
    while (this.pos < this.input.length && this.peek() !== '"') {
      if (this.peek() === "\\") {
        this.advance();
        value += this.parseEscape();
      } else {
        value += this.peek();
        this.advance();
      }
    }
    this.expect('"');
    return { type: "literal", value };
  }

  private parseEscape(): string {
    const c = this.peek();
    this.advance();
    switch (c) {
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      case "\\":
        return "\\";
      case "'":
        return "'";
      case '"':
        return '"';
      case "[":
        return "[";
      case "]":
        return "]";
      default:
        return c ?? "";
    }
  }

  private parseCharClass(): Expr {
    this.expect("[");
    let negated = false;
    if (this.peek() === "^") {
      negated = true;
      this.advance();
    }

    let chars = "";
    while (this.pos < this.input.length && this.peek() !== "]") {
      if (this.peek() === "\\") {
        this.advance();
        chars += this.parseEscape();
      } else {
        chars += this.peek();
        this.advance();
      }
    }
    this.expect("]");
    return { type: "charClass", chars, negated };
  }

  private parseIdent(): string {
    this.skipWs();
    const start = this.pos;
    while (this.pos < this.input.length && isIdentChar(this.input[this.pos])) {
      this.pos++;
    }
    if (this.pos === start) {
      throw new Error(
        `Expected identifier at position ${this.pos}: "${this.input.substring(this.pos, this.pos + 20)}"`,
      );
    }
    return this.input.substring(start, this.pos);
  }

  /** Lookahead: check if current position is an identifier followed by '<-' */
  private isAtRuleStart(): boolean {
    const saved = this.pos;
    // Check if there's an identifier at current position
    if (!isIdentChar(this.input[this.pos])) return false;
    while (this.pos < this.input.length && isIdentChar(this.input[this.pos])) {
      this.pos++;
    }
    // Skip whitespace
    while (
      this.pos < this.input.length &&
      (this.input[this.pos] === " " ||
        this.input[this.pos] === "\t" ||
        this.input[this.pos] === "\n" ||
        this.input[this.pos] === "\r")
    ) {
      this.pos++;
    }
    const isRule = this.input.substring(this.pos, this.pos + 2) === "<-";
    this.pos = saved;
    return isRule;
  }

  private peek(): string | undefined {
    return this.input[this.pos];
  }

  private advance(): void {
    this.pos++;
  }

  private expect(s: string): void {
    for (let i = 0; i < s.length; i++) {
      if (this.input[this.pos + i] !== s[i]) {
        throw new Error(
          `Expected "${s}" at position ${this.pos}, got "${this.input.substring(this.pos, this.pos + s.length)}"`,
        );
      }
    }
    this.pos += s.length;
  }

  private skipWs(): void {
    while (this.pos < this.input.length) {
      const c = this.input[this.pos];
      if (c === " " || c === "\t" || c === "\n" || c === "\r") {
        this.pos++;
      } else if (c === "#") {
        // Line comment
        while (this.pos < this.input.length && this.input[this.pos] !== "\n") {
          this.pos++;
        }
      } else {
        break;
      }
    }
  }
}

function isIdentChar(c: string): boolean {
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_";
}
