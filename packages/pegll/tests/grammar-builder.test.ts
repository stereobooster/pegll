import { describe, it, expect } from "vitest";
import {
  grammar,
  ref,
  lit,
  charClass,
  seq,
  ordered,
  unordered,
  posLookahead,
  negLookahead,
  optional,
  zeroOrMore,
  oneOrMore,
  empty,
  any,
} from "../src/grammar/builder.js";
import { normalize } from "../src/grammar/normalize.js";

describe("grammar builder", () => {
  it("builds a simple grammar", () => {
    const g = grammar("S")
      .rule("S", seq(lit("a"), lit("b")))
      .build();

    expect(g.start).toBe("S");
    expect(g.rules).toHaveLength(1);
    expect(g.rules[0].name).toBe("S");
    expect(g.rules[0].expr.type).toBe("seq");
  });

  it("builds grammar with ordered choice", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b")))
      .build();

    expect(g.rules[0].expr.type).toBe("orderedChoice");
  });

  it("builds grammar with unordered choice", () => {
    const g = grammar("S")
      .rule("S", unordered(lit("a"), lit("b")))
      .build();

    expect(g.rules[0].expr.type).toBe("unorderedChoice");
  });

  it("single alt reduces to atom", () => {
    const expr = ordered(lit("x"));
    expect(expr.type).toBe("literal");
  });
});

describe("normalize", () => {
  it("normalizes a simple sequence grammar", () => {
    const g = grammar("S")
      .rule("S", seq(lit("a"), lit("b")))
      .build();

    const ng = normalize(g);
    expect(ng.startRule).toBe(0);
    expect(ng.rules.length).toBeGreaterThanOrEqual(1);
    expect(ng.rules[0].name).toBe("S");
    expect(ng.rules[0].alternates).toHaveLength(1);
    expect(ng.rules[0].alternates[0].symbols).toHaveLength(2);
  });

  it("normalizes ordered choice", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b")))
      .build();

    const ng = normalize(g);
    expect(ng.rules[0].ordered).toBe(true);
    expect(ng.rules[0].alternates).toHaveLength(2);
  });

  it("desugars optional", () => {
    const g = grammar("S")
      .rule("S", optional(lit("a")))
      .build();

    const ng = normalize(g);
    // S now references a fresh NT that has two alternates: 'a' / ε
    expect(ng.rules.length).toBeGreaterThan(1);
    const freshRule = ng.rules.find((r) => r.name.startsWith("_opt_"));
    expect(freshRule).toBeDefined();
    expect(freshRule!.alternates).toHaveLength(2);
    expect(freshRule!.ordered).toBe(true);
  });

  it("desugars zeroOrMore", () => {
    const g = grammar("S")
      .rule("S", zeroOrMore(lit("a")))
      .build();

    const ng = normalize(g);
    const rep0Rule = ng.rules.find((r) => r.name.startsWith("_rep0_"));
    expect(rep0Rule).toBeDefined();
    expect(rep0Rule!.alternates).toHaveLength(2); // a rep0 / ε
  });

  it("desugars oneOrMore", () => {
    const g = grammar("S")
      .rule("S", oneOrMore(lit("a")))
      .build();

    const ng = normalize(g);
    const rep1Rule = ng.rules.find((r) => r.name.startsWith("_rep1_"));
    expect(rep1Rule).toBeDefined();
    expect(rep1Rule!.alternates).toHaveLength(1); // a rep0
  });

  it("collects terminals", () => {
    const g = grammar("S")
      .rule("S", seq(lit("hello"), charClass("0-9")))
      .build();

    const ng = normalize(g);
    expect(ng.terminals).toHaveLength(2);
    expect(ng.terminals[0].isLiteral).toBe(true);
    expect(ng.terminals[1].isLiteral).toBe(false);
  });
});
