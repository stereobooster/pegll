import type { Expr, Rule, Grammar } from "./types.js";

// --- Expression constructors ---

export function ref(name: string): Expr {
  return { type: "nt", name };
}

export function lit(value: string): Expr {
  return { type: "literal", value };
}

export function charClass(chars: string, negated?: boolean): Expr {
  return { type: "charClass", chars, negated };
}

export function any(): Expr {
  return { type: "any" };
}

export function seq(...exprs: Expr[]): Expr {
  if (exprs.length === 1) return exprs[0];
  return { type: "seq", exprs };
}

export function ordered(...alts: Expr[]): Expr {
  if (alts.length === 1) return alts[0];
  return { type: "orderedChoice", alts };
}

export function unordered(...alts: Expr[]): Expr {
  if (alts.length === 1) return alts[0];
  return { type: "unorderedChoice", alts };
}

export function posLookahead(expr: Expr): Expr {
  return { type: "posLookahead", expr };
}

export function negLookahead(expr: Expr): Expr {
  return { type: "negLookahead", expr };
}

export function optional(expr: Expr): Expr {
  return { type: "optional", expr };
}

export function zeroOrMore(expr: Expr): Expr {
  return { type: "zeroOrMore", expr };
}

export function oneOrMore(expr: Expr): Expr {
  return { type: "oneOrMore", expr };
}

export function empty(): Expr {
  return { type: "empty" };
}

// --- Grammar builder ---

class GrammarBuilder {
  private rules: Rule[] = [];
  private startName: string;

  constructor(start: string) {
    this.startName = start;
  }

  rule(name: string, expr: Expr): GrammarBuilder {
    this.rules.push({ name, expr });
    return this;
  }

  build(): Grammar {
    return {
      start: this.startName,
      rules: this.rules,
    };
  }
}

export function grammar(start: string): GrammarBuilder {
  return new GrammarBuilder(start);
}
