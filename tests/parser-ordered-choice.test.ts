import { describe, it, expect } from "vitest";
import { grammar, ref, lit, seq, ordered } from "../src/grammar/builder.js";
import { parse } from "../src/parser/parser.js";

describe("parser - ordered choice", () => {
  it("selects first matching alternative", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b")))
      .build();

    const ra = parse(g, "a");
    expect(ra.success).toBe(true);
    expect(ra.rightExtent).toBe(1);

    const rb = parse(g, "b");
    expect(rb.success).toBe(true);
    expect(rb.rightExtent).toBe(1);
  });

  it("fails when no alternative matches", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b")))
      .build();
    const result = parse(g, "c");
    expect(result.success).toBe(false);
  });

  it("first match wins with overlapping prefixes", () => {
    const g = grammar("S")
      .rule("S", ordered(seq(lit("a"), lit("b")), seq(lit("a"), lit("c"))))
      .build();

    const r = parse(g, "ab");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(2);

    // 'ac' should also work via second alt
    const r2 = parse(g, "ac");
    expect(r2.success).toBe(true);
    expect(r2.rightExtent).toBe(2);
  });

  it("handles three alternatives", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b"), lit("c")))
      .build();

    expect(parse(g, "a").success).toBe(true);
    expect(parse(g, "b").success).toBe(true);
    expect(parse(g, "c").success).toBe(true);
    expect(parse(g, "d").success).toBe(false);
  });

  it("ordered choice with nonterminals", () => {
    const g = grammar("S")
      .rule("S", ordered(ref("A"), ref("B")))
      .rule("A", seq(lit("a"), lit("b")))
      .rule("B", seq(lit("c"), lit("d")))
      .build();

    expect(parse(g, "ab").success).toBe(true);
    expect(parse(g, "cd").success).toBe(true);
    expect(parse(g, "ac").success).toBe(false);
  });
});
