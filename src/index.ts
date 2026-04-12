// Grammar types
export type { Expr, Rule, Grammar, NormalizedGrammar } from "./grammar/types.js";

// Grammar builder API
export {
  grammar,
  ref,
  lit,
  charClass,
  any,
  seq,
  ordered,
  unordered,
  posLookahead,
  negLookahead,
  optional,
  zeroOrMore,
  oneOrMore,
  empty,
} from "./grammar/builder.js";

// PEG text syntax parser
export { parseGrammar } from "./grammar-parser/peg-syntax.js";

// Parser
export { parse, parseNormalized } from "./parser/parser.js";
export type { ParseResult, ParseError } from "./parser/parser.js";

// Parse tree extraction
export { extractTree } from "./result/tree.js";
export type { ParseNode, TokenNode, ParseTreeChild } from "./result/tree.js";
