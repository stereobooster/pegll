import { describe, it, expect } from "vitest";
import { grammar, lit, seq, optional, zeroOrMore, oneOrMore } from "../src/grammar/builder.js";
import { parse } from "../src/parser/parser.js";

describe("parser - repetition", () => {
  it("optional: matches present", () => {
    const g = grammar("S")
      .rule("S", seq(optional(lit("a")), lit("b")))
      .build();
    const r = parse(g, "ab");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(2);
  });

  it("optional: matches absent", () => {
    const g = grammar("S")
      .rule("S", seq(optional(lit("a")), lit("b")))
      .build();
    const r = parse(g, "b");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(1);
  });

  it("zeroOrMore: matches zero", () => {
    const g = grammar("S")
      .rule("S", seq(zeroOrMore(lit("a")), lit("b")))
      .build();
    const r = parse(g, "b");
    expect(r.success).toBe(true);
  });

  it("zeroOrMore: matches multiple", () => {
    const g = grammar("S")
      .rule("S", seq(zeroOrMore(lit("a")), lit("b")))
      .build();
    const r = parse(g, "aaab");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(4);
  });

  it("oneOrMore: fails on zero", () => {
    const g = grammar("S")
      .rule("S", seq(oneOrMore(lit("a")), lit("b")))
      .build();
    const r = parse(g, "b");
    expect(r.success).toBe(false);
  });

  it("oneOrMore: matches one", () => {
    const g = grammar("S")
      .rule("S", seq(oneOrMore(lit("a")), lit("b")))
      .build();
    const r = parse(g, "ab");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(2);
  });

  it("oneOrMore: matches multiple", () => {
    const g = grammar("S")
      .rule("S", seq(oneOrMore(lit("a")), lit("b")))
      .build();
    const r = parse(g, "aaab");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(4);
  });
});
