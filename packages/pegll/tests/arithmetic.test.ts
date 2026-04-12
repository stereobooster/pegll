import { describe, it, expect } from "vitest";
import { parseGrammar } from "../src/grammar-parser/peg-syntax.js";
import { parse } from "../src/parser/parser.js";
import { extractTree, type ParseNode, type TokenNode } from "../src/result/tree.js";

const ARITH_GRAMMAR = `
  Expr   <- Sum
  Sum    <- Product '+' Sum / Product '-' Sum / Product
  Product <- Atom '*' Product / Atom '/' Product / Atom
  Atom   <- '(' Expr ')' / [0-9]+
`;

describe("arithmetic parser", () => {
  const g = parseGrammar(ARITH_GRAMMAR);

  it("parses a single number", () => {
    const r = parse(g, "42");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(2);
  });

  it("parses addition", () => {
    const r = parse(g, "1+2");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(3);
  });

  it("parses multiplication", () => {
    const r = parse(g, "3*4");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(3);
  });

  it("parses mixed operators", () => {
    const r = parse(g, "1+2*3");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(5);
  });

  it("parses parenthesized expressions", () => {
    const r = parse(g, "(1+2)*3");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(7);
  });

  it("parses complex expression", () => {
    const r = parse(g, "(1+2)*(3+4)");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(11);
  });

  it("fails on invalid input", () => {
    const r = parse(g, "+1");
    expect(r.success).toBe(false);
  });

  it("extracts parse tree", () => {
    const r = parse(g, "1+2");
    expect(r.success).toBe(true);

    const tree = extractTree(r.bsr, r.grammar, r.slotTable, "1+2");
    expect(tree).not.toBeNull();
    expect(tree!.rule).toBe("Expr");
  });
});
