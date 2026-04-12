# PEGLL

A TypeScript implementation of the PEGLL parsing algorithm — Parsing Expression Grammars with Generalized LL parsing.

Based on the paper ["Parsing Expression GLL"](https://arxiv.org/abs/2205.04600) by Moss, Harrington, and Hoppe (2022), with reference to the [Go implementation](https://github.com/bruceiv/pegll).

## What is PEGLL?

PEGLL extends the [GLL parsing algorithm](https://doi.org/10.1016/j.entcs.2010.08.041) for context-free grammars to also support [Parsing Expression Grammar](https://bford.info/packrat/) (PEG) operators: ordered choice and lookahead. The result is a parser that handles a common superset of context-free grammars and parsing expression grammars.

Standard PEG parsers use recursive descent with backtracking, which cannot handle left-recursive grammars. Standard GLL parsers handle all context-free grammars (including left-recursive ones) but only support unordered choice. PEGLL combines both: it handles left recursion via GLL's graph-structured approach while supporting PEG's ordered choice and lookahead via a novel data structure called the **FailCRF**.

### Supported operators

| Operator           | Syntax (text)      | Syntax (builder)         | Semantics                                |
| ------------------ | ------------------ | ------------------------ | ---------------------------------------- |
| Sequence           | `A B C`            | `seq(A, B, C)`           | Match A then B then C                    |
| Ordered choice     | `A / B`            | `ordered(A, B)`          | Try A first; only try B if A fails       |
| Unordered choice   | `A \| B`           | `unordered(A, B)`        | Try all alternatives (CFG-style)         |
| Positive lookahead | `&A`               | `posLookahead(A)`        | Assert A matches without consuming input |
| Negative lookahead | `!A`               | `negLookahead(A)`        | Assert A does not match, consume nothing |
| Optional           | `A?`               | `optional(A)`            | Match A zero or one times (greedy)       |
| Zero-or-more       | `A*`               | `zeroOrMore(A)`          | Match A zero or more times (greedy)      |
| One-or-more        | `A+`               | `oneOrMore(A)`           | Match A one or more times (greedy)       |
| Any character      | `.`                | `any()`                  | Match any single character               |
| Literal            | `'abc'` or `"abc"` | `lit('abc')`             | Match exact string                       |
| Character class    | `[a-z]`            | `charClass('a-z')`       | Match one character in range             |
| Negated class      | `[^0-9]`           | `charClass('0-9', true)` | Match one character not in range         |

## Quick start

### Installation

```
npm install
```

### Using the text-based grammar syntax

```typescript
import { parseGrammar, parse, extractTree } from "pegll";

const grammar = parseGrammar(`
  Expr    <- Sum
  Sum     <- Product '+' Sum / Product '-' Sum / Product
  Product <- Atom '*' Product / Atom '/' Product / Atom
  Atom    <- '(' Expr ')' / [0-9]+
`);

const result = parse(grammar, "1+2*3");
if (result.success) {
  const tree = extractTree(
    result.bsr,
    result.grammar,
    result.slotTable,
    "1+2*3",
  );
  console.log(JSON.stringify(tree, null, 2));
}
```

### Using the programmatic builder API

```typescript
import {
  grammar,
  ref,
  lit,
  seq,
  ordered,
  charClass,
  oneOrMore,
  parse,
} from "pegll";

const g = grammar("Expr")
  .rule("Expr", ref("Sum"))
  .rule(
    "Sum",
    ordered(
      seq(ref("Product"), lit("+"), ref("Sum")),
      seq(ref("Product"), lit("-"), ref("Sum")),
      ref("Product"),
    ),
  )
  .rule(
    "Product",
    ordered(
      seq(ref("Atom"), lit("*"), ref("Product")),
      seq(ref("Atom"), lit("/"), ref("Product")),
      ref("Atom"),
    ),
  )
  .rule(
    "Atom",
    ordered(seq(lit("("), ref("Expr"), lit(")")), oneOrMore(charClass("0-9"))),
  )
  .build();

const result = parse(g, "(1+2)*3");
console.log(result.success); // true
```

### Text grammar syntax reference

```
# Line comments start with #

# Rules use <- arrow. Semicolons are optional.
RuleName <- Expression ;

# Ordered choice (PEG: first match wins)
Expr <- Alt1 / Alt2 / Alt3

# Unordered choice (CFG: all alternatives tried)
Expr <- Alt1 | Alt2 | Alt3

# Sequence
Seq <- A B C

# Literals (single or double quotes, with escapes)
Lit <- 'hello' "world" '\n' '\t'

# Character classes (same as regex)
Digit <- [0-9]
Alpha <- [a-zA-Z_]
NotDigit <- [^0-9]

# Any character
Any <- .

# Repetition
Opt   <- A?     # zero or one
Star  <- A*     # zero or more
Plus  <- A+     # one or more

# Lookahead
Pos <- &A B     # assert A matches, then match B
Neg <- !A B     # assert A fails, then match B

# Parenthesized groups
Group <- ('a' / 'b') 'c'
```

## API reference

### `parseGrammar(text: string): Grammar`

Parse a PEG grammar from text notation. Returns a `Grammar` object. The first rule is used as the start symbol.

### `grammar(startRule: string): GrammarBuilder`

Create a grammar programmatically. Chain `.rule(name, expr)` calls and finish with `.build()`.

### `parse(grammar: Grammar, input: string): ParseResult`

Parse an input string using the given grammar. Returns:

```typescript
interface ParseResult {
  success: boolean; // Did the start rule match?
  rightExtent: number; // How far the match reached (-1 if failed)
  errors: ParseError[]; // Parse errors with position info
  bsr: BSRSet; // Binary Subtree Representation (parse forest)
  grammar: NormalizedGrammar; // Normalized grammar used internally
  slotTable: SlotTable; // Grammar slots (for tree extraction)
}
```

### `extractTree(bsr, grammar, slotTable, input): ParseNode | null`

Extract a concrete parse tree from the BSR set. Returns `null` if parsing failed. Picks the longest match from the start rule.

```typescript
interface ParseNode {
  type: "node";
  rule: string; // Nonterminal name
  alt: number; // Which alternate matched
  children: ParseTreeChild[]; // Child nodes
  start: number; // Start position in input
  end: number; // End position in input
}

interface TokenNode {
  type: "token";
  terminal: string; // Terminal name
  value: string; // Matched text
  start: number;
  end: number;
}
```

### Expression constructors

All return `Expr` and can be composed freely:

- `ref(name)` — nonterminal reference
- `lit(value)` — string literal
- `charClass(chars, negated?)` — character class, e.g. `charClass('a-z')`
- `any()` — match any single character
- `seq(...exprs)` — sequence
- `ordered(...alts)` — ordered choice (PEG `/`)
- `unordered(...alts)` — unordered choice (CFG `|`)
- `posLookahead(expr)` — positive lookahead `&`
- `negLookahead(expr)` — negative lookahead `!`
- `optional(expr)` — `?`
- `zeroOrMore(expr)` — `*`
- `oneOrMore(expr)` — `+`
- `empty()` — matches empty string

## Architecture

### Design decisions

#### Runtime parser, not code generator

The [reference Go implementation](https://github.com/bruceiv/pegll) is a **parser generator** — it reads a grammar file and emits Go source code containing a compiled switch-statement parser. This TypeScript implementation is a **runtime parser library** instead: you define a grammar (programmatically or from text) and call `parse(grammar, input)` at runtime.

Rationale: runtime interpretation is more idiomatic for TypeScript/JS, provides a better developer experience (no build step, hot reloading), and is fast enough for typical grammar sizes thanks to V8's JIT compilation.

#### Paper's FailCRF approach, not reference's FilterByOrderedChoice

The paper and the Go reference handle ordered choice differently:

- **Paper (our approach)**: `addNt(X, i)` only enqueues the **first alternate**. Subsequent alternates are reached through **fail edges** in the FailCRF. When alternate 1 fails, `rtn(X, j, fail)` propagates through fail edges to enqueue alternate 2, and so on. Ordered choice is enforced **during parsing**.

- **Reference implementation**: `ntAdd` enqueues **all alternates** that pass `testSelect` (GLL-style), then `FilterByOrderedChoice` post-processes the BSR to remove lower-priority matches. Ordered choice is enforced **after parsing**.

We follow the paper's approach. It is more elegant, produces correct results during parsing without a post-processing step, and faithfully implements the FailCRF data structure that is the paper's primary contribution.

#### Multi-token lexer

Traditional lexers return one token at each position (longest match). The PEGLL lexer returns **all matching tokens** at each position — every terminal pattern is tried, and the parser chooses which to use based on PEG context and FIRST sets. This is necessary because PEG's ordered choice may impose context-sensitive priorities between tokens (paper Section 4.1).

Implementation uses JavaScript `RegExp` with the sticky flag (`y`) for position-anchored matching. Results are cached per position via `Int32Array` (one entry per terminal type) for O(1) lookups.

#### Syntactic sugar via desugaring

The repetition operators `?`, `*`, `+` are not built into the core parser. Instead they are desugared into fresh nonterminals with ordered choice during grammar normalization, per the paper's Figure 10:

- `α?` becomes a fresh rule `R := α / ε`
- `α*` becomes a fresh rule `R := α R / ε`
- `α+` becomes a fresh rule `R1 := α R0` where `R0 := α R0 / ε`

This keeps the core parser simple — it only needs to handle sequences, nonterminal calls, terminals, and lookaheads.

#### Unordered choice via pass/fail duplication

Unordered choice (the CFG `|` operator) is supported alongside ordered choice. The approach is from the paper's Figure 11: each alternate is duplicated into a "fail" variant and a "pass" variant. Fail variants chain sequentially (like ordered choice), but on success they also enqueue the next pass variant. Pass variants continue regardless of success or failure. The nonterminal only fails if all fail-alternates fail.

### Module structure

```
src/
├── grammar/
│   ├── types.ts          Grammar AST types (Expr, Rule, Grammar, NormalizedGrammar)
│   ├── builder.ts        Programmatic fluent API for grammar construction
│   ├── desugar.ts        Expand ?, *, + into fresh nonterminals (paper Fig 10)
│   └── normalize.ts      Flatten grammar into NormalizedRule[] with terminal registry
├── grammar-parser/
│   └── peg-syntax.ts     Hand-written recursive descent parser for PEG text syntax
├── slots/
│   └── slots.ts          Grammar slot generation: each position in each alternate
│                          gets a slot ID, with fail-chain linking for ordered choice
├── firstfollow/
│   └── firstfollow.ts    FIRST set computation via iterative fixed-point (Dragon Book)
├── lexer/
│   └── lexer.ts          Multi-token lexer: returns all matches per position
├── parser/
│   ├── parser.ts         Core PEGLL parse loop (paper Figures 2-9)
│   ├── descriptors.ts    Descriptor queue R (working set) and cache U (seen set)
│   ├── crf.ts            FailCRF: call-return forest with match and fail edges
│   └── bsr.ts            Binary Subtree Representation: compact parse forest
├── result/
│   └── tree.ts           Extract concrete parse trees from BSR
└── index.ts              Public API exports
```

### Core algorithm

The parser implements the PEGLL algorithm from the paper's Figures 2-9 as a runtime interpreter. The key data structures are:

**Descriptors** — triples `(slot, k, i)` where `slot` is a grammar slot ID (position within a rule), `k` is the position where the current rule started (the "cluster" position), and `i` is the current input position. The working queue `R` holds descriptors to process; the seen cache `U` prevents reprocessing.

**FailCRF** — a graph where cluster nodes `(nonterminal, position)` have two types of outgoing edges: **match edges** leading to the slot to resume at on successful parse, and **fail edges** leading to the slot to resume at on failure. This dual-path structure is the paper's key contribution — it enables PEG's ordered choice and negative lookahead within GLL's framework.

**BSR set** — Binary Subtree Representation. Each entry is a 4-tuple `(slot, left, pivot, right)` recording that a nonterminal matched input from `left` to `right`, with the last symbol starting at `pivot`. Parse trees are reconstructed from BSR entries by chaining backwards through intermediate pivots.

**Grammar slots** — each position in each alternate of each rule gets a unique integer ID. Slots are laid out sequentially within alternates, so `nextSlot` is always `id + 1`. Each alternate's first slot has a `failTarget` pointing to the next alternate's first slot (for ordered choice), or to the synthesized failure slot at the end. The failure slot calls `rtn(NT, position, FAIL)`.

The parse loop:

1. Seed the descriptor queue with `addNt(startRule, 0)`
2. While the queue is non-empty, pop a descriptor `(slot, cU, cI)`
3. If the slot is a failure slot: call `rtn(NT, cU, FAIL)` to propagate failure through fail edges
4. If the slot is at end-of-rule: call `rtn(NT, cU, cI)` to propagate the match through match edges
5. Otherwise, inspect the current symbol at the slot position:
   - **Terminal**: check the token set at `cI`. If the terminal matches, add a BSR entry and advance to the next slot. If not, jump to the fail target.
   - **Nonterminal**: call `call(matchSlot, failSlot, NT, cU, cI)` to enter the FailCRF — this either starts parsing the nonterminal (if new) or reuses cached results (if already parsed at this position).
   - **Positive lookahead `&NT`**: same as nonterminal call, but `addMatch` does not advance the input position.
   - **Negative lookahead `!NT`**: call with match and fail slots **swapped** — success of the inner nonterminal triggers the fail path, and vice versa.

The `call` function manages the FailCRF: it creates cluster and return nodes, adds match/fail edges, and either starts parsing the nonterminal (via `addNt`) or propagates already-cached results from the popped cache. The `rtn` function records results in the popped cache and propagates them to all registered match or fail edges.

### FIRST sets and testSelect

FIRST sets are computed using the standard iterative fixed-point algorithm from the Dragon Book. For each grammar slot, the FIRST set contains all terminal types that can appear next. The slot is also flagged as nullable if the remaining symbols can all derive the empty string.

The `testSelect` function (paper Figure 9) checks whether parsing should proceed at a given slot by examining the token set at the current position. It returns the longest right extent among all tokens whose type is in the slot's FIRST set, or the current position if the slot is nullable, or -1 if no match is possible.

### Performance characteristics

- **Time**: O(n^3) worst case for highly ambiguous grammars; O(n) typical case for deterministic PEG-style grammars
- **Space**: proportional to the number of descriptors processed, which is bounded by O(n^2 \* |grammar|) worst case
- **Lexer**: O(n \* |terminals|) with memoization. Uses `Int32Array` for token sets.
- **Descriptor dedup**: O(1) via `Set<string>` with encoded keys `"slot:k:i"`
- **CRF edges**: O(1) add/lookup via `Set<string>` for dedup, arrays for iteration

## Tests

```
npm test
```

## Roadmap

- [ ] Check how ambiguous grammars are handled
- [ ] Check how errors are reported
- [ ] Support `<x>` token, like in [powderizer](https://github.com/stereobooster/powderizer). In general chack if it can produce simplified tree like in powderizer
- [ ] Support macros and imports, like in [Rosie Pattern Language](https://gitlab.com/rosie-pattern-language/rosie/-/blob/master/doc/rpl.md)
- [ ] Parser generator — generate standalone TypeScript parser source from a grammar (compiled switch-statement, like the Go reference) for better performance
- [ ] Add benchmarks
- [ ] Investigate if incremental parsing is possible

## References

- Moss, Harrington, Hoppe. ["Parsing Expression GLL."](https://arxiv.org/abs/2205.04600) arXiv:2205.04600, 2022.
- Scott, Johnstone. ["GLL Parsing."](https://doi.org/10.1016/j.entcs.2010.08.041) ENTCS 253(7), 2010.
- Scott, Johnstone, van Binsbergen. ["Derivation Representation Using Binary Subtree Sets."](https://doi.org/10.1016/j.scico.2019.01.008) SCP 175, 2019.
- Ford. ["Packrat Parsing: a Practical Linear-Time Algorithm with Backtracking."](https://bford.info/pub/lang/packrat-icfp02/) MIT Master's Thesis, 2002.
- Ackerman. [GoGLL parser generator.](https://github.com/goccmack/gogll) 2019.
- Bruceiv. [PEGLL reference implementation.](https://github.com/bruceiv/pegll) 2021.

## License

MIT
