import { describe, it, expect } from "vitest";
import { parseGrammar } from "../src/grammar-parser/peg-syntax.js";

describe("PEG syntax parser", () => {
  it("parses a simple rule", () => {
    const g = parseGrammar(`S <- 'a' 'b'`);
    expect(g.start).toBe("S");
    expect(g.rules).toHaveLength(1);
    expect(g.rules[0].expr.type).toBe("seq");
  });

  it("parses ordered choice", () => {
    const g = parseGrammar(`S <- 'a' / 'b'`);
    expect(g.rules[0].expr.type).toBe("orderedChoice");
  });

  it("parses unordered choice", () => {
    const g = parseGrammar(`S <- 'a' | 'b'`);
    expect(g.rules[0].expr.type).toBe("unorderedChoice");
  });

  it("parses multiple rules", () => {
    const g = parseGrammar(`
      S <- A B
      A <- 'a'
      B <- 'b'
    `);
    expect(g.rules).toHaveLength(3);
    expect(g.start).toBe("S");
  });

  it("parses suffixes", () => {
    const g = parseGrammar(`S <- 'a'? 'b'* 'c'+`);
    const expr = g.rules[0].expr;
    expect(expr.type).toBe("seq");
    if (expr.type === "seq") {
      expect(expr.exprs[0].type).toBe("optional");
      expect(expr.exprs[1].type).toBe("zeroOrMore");
      expect(expr.exprs[2].type).toBe("oneOrMore");
    }
  });

  it("parses lookahead", () => {
    const g = parseGrammar(`S <- &'a' 'a' 'b' / !'b' 'c'`);
    expect(g.rules[0].expr.type).toBe("orderedChoice");
  });

  it("parses char class", () => {
    const g = parseGrammar(`S <- [a-z]+`);
    const expr = g.rules[0].expr;
    expect(expr.type).toBe("oneOrMore");
  });

  it("parses negated char class", () => {
    const g = parseGrammar(`S <- [^0-9]+`);
    const expr = g.rules[0].expr;
    expect(expr.type).toBe("oneOrMore");
    if (expr.type === "oneOrMore") {
      expect(expr.expr.type).toBe("charClass");
      if (expr.expr.type === "charClass") {
        expect(expr.expr.negated).toBe(true);
      }
    }
  });

  it("parses any", () => {
    const g = parseGrammar(`S <- .`);
    expect(g.rules[0].expr.type).toBe("any");
  });

  it("parses parenthesized groups", () => {
    const g = parseGrammar(`S <- ('a' / 'b') 'c'`);
    expect(g.rules[0].expr.type).toBe("seq");
  });

  it("parses double-quoted strings", () => {
    const g = parseGrammar(`S <- "hello"`);
    expect(g.rules[0].expr.type).toBe("literal");
    if (g.rules[0].expr.type === "literal") {
      expect(g.rules[0].expr.value).toBe("hello");
    }
  });

  it("parses escape sequences", () => {
    const g = parseGrammar(`S <- '\\n' '\\t'`);
    const expr = g.rules[0].expr;
    expect(expr.type).toBe("seq");
    if (expr.type === "seq") {
      expect(expr.exprs[0]).toEqual({ type: "literal", value: "\n" });
      expect(expr.exprs[1]).toEqual({ type: "literal", value: "\t" });
    }
  });

  it("supports line comments", () => {
    const g = parseGrammar(`
      # This is a comment
      S <- 'a' # inline comment
    `);
    expect(g.rules).toHaveLength(1);
  });

  it("supports optional semicolons", () => {
    const g = parseGrammar(`
      S <- A B ;
      A <- 'a' ;
      B <- 'b' ;
    `);
    expect(g.rules).toHaveLength(3);
  });
});
