import { describe, it, expect } from "vitest";
import { grammar, ref, lit, seq, ordered, charClass, empty } from "../src/grammar/builder.js";
import { parse } from "../src/parser/parser.js";
import { extractTree } from "../src/result/tree.js";

describe("parser - basic", () => {
  it("parses a single terminal", () => {
    const g = grammar("S").rule("S", lit("a")).build();
    const result = parse(g, "a");
    expect(result.success).toBe(true);
    expect(result.rightExtent).toBe(1);
  });

  it("fails on non-matching terminal", () => {
    const g = grammar("S").rule("S", lit("a")).build();
    const result = parse(g, "b");
    expect(result.success).toBe(false);
  });

  it("parses a sequence of terminals", () => {
    const g = grammar("S")
      .rule("S", seq(lit("a"), lit("b"), lit("c")))
      .build();
    const result = parse(g, "abc");
    expect(result.success).toBe(true);
    expect(result.rightExtent).toBe(3);
  });

  it("fails on incomplete sequence", () => {
    const g = grammar("S")
      .rule("S", seq(lit("a"), lit("b")))
      .build();
    const result = parse(g, "a");
    expect(result.success).toBe(false);
  });

  it("parses nonterminal reference", () => {
    const g = grammar("S").rule("S", ref("A")).rule("A", lit("x")).build();
    const result = parse(g, "x");
    expect(result.success).toBe(true);
  });

  it("parses nested nonterminals", () => {
    const g = grammar("S")
      .rule("S", seq(ref("A"), ref("B")))
      .rule("A", lit("a"))
      .rule("B", lit("b"))
      .build();
    const result = parse(g, "ab");
    expect(result.success).toBe(true);
    expect(result.rightExtent).toBe(2);
  });

  it("parses empty rule", () => {
    const g = grammar("S").rule("S", empty()).build();
    const result = parse(g, "");
    expect(result.success).toBe(true);
    expect(result.rightExtent).toBe(0);
  });

  it("parses character class", () => {
    const g = grammar("S").rule("S", charClass("0-9")).build();
    const result = parse(g, "5");
    expect(result.success).toBe(true);
    expect(result.rightExtent).toBe(1);
  });

  it("extracts parse tree for simple sequence", () => {
    const g = grammar("S")
      .rule("S", seq(ref("A"), ref("B")))
      .rule("A", lit("a"))
      .rule("B", lit("b"))
      .build();
    const result = parse(g, "ab");
    expect(result.success).toBe(true);

    const tree = extractTree(result.bsr, result.grammar, result.slotTable, "ab");
    expect(tree).not.toBeNull();
    expect(tree!.rule).toBe("S");
    expect(tree!.children).toHaveLength(2);
    expect(tree!.children[0].type).toBe("node");
    if (tree!.children[0].type === "node") {
      expect(tree!.children[0].rule).toBe("A");
    }
  });
});
