/** User-facing grammar expression type */
export type Expr =
  | { type: "nt"; name: string }
  | { type: "literal"; value: string }
  | { type: "charClass"; chars: string; negated?: boolean }
  | { type: "any" }
  | { type: "seq"; exprs: Expr[] }
  | { type: "orderedChoice"; alts: Expr[] }
  | { type: "unorderedChoice"; alts: Expr[] }
  | { type: "posLookahead"; expr: Expr }
  | { type: "negLookahead"; expr: Expr }
  | { type: "optional"; expr: Expr }
  | { type: "zeroOrMore"; expr: Expr }
  | { type: "oneOrMore"; expr: Expr }
  | { type: "empty" };

/** A named grammar rule */
export interface Rule {
  name: string;
  expr: Expr;
}

/** Complete user-facing grammar */
export interface Grammar {
  start: string;
  rules: Rule[];
}

// --- Normalized form (after desugaring and flattening) ---

/** Atom in a normalized alternate: a flat terminal, nonterminal, or lookahead */
export type Atom =
  | { type: "nt"; index: number }
  | { type: "terminal"; index: number }
  | { type: "posLookahead"; ntIndex: number }
  | { type: "negLookahead"; ntIndex: number };

/** A single alternate in normalized form: a flat sequence of atoms */
export interface NormalizedAlternate {
  symbols: Atom[];
}

/** A normalized rule with flat alternates */
export interface NormalizedRule {
  name: string;
  ordered: boolean;
  alternates: NormalizedAlternate[];
}

/** Terminal pattern definition */
export interface TerminalDef {
  name: string;
  pattern: RegExp;
  isLiteral: boolean;
}

/** Fully normalized grammar ready for parsing */
export interface NormalizedGrammar {
  startRule: number;
  rules: NormalizedRule[];
  terminals: TerminalDef[];
  ntNames: string[];
  terminalNames: string[];
}
