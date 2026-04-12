import { describe, it, expect } from "vitest";
import { grammar, lit, seq, unordered } from "../src/grammar/builder.js";
import { parse } from "../src/parser/parser.js";

describe("parser - unordered choice", () => {
  it("matches first alternative", () => {
    const g = grammar("S")
      .rule("S", unordered(lit("a"), lit("b")))
      .build();
    const r = parse(g, "a");
    expect(r.success).toBe(true);
  });

  it("matches second alternative", () => {
    const g = grammar("S")
      .rule("S", unordered(lit("a"), lit("b")))
      .build();
    const r = parse(g, "b");
    expect(r.success).toBe(true);
  });

  it("fails when no alternative matches", () => {
    const g = grammar("S")
      .rule("S", unordered(lit("a"), lit("b")))
      .build();
    const r = parse(g, "c");
    expect(r.success).toBe(false);
  });

  it("matches with sequences", () => {
    const g = grammar("S")
      .rule("S", unordered(seq(lit("a"), lit("b")), seq(lit("c"), lit("d"))))
      .build();
    expect(parse(g, "ab").success).toBe(true);
    expect(parse(g, "cd").success).toBe(true);
    expect(parse(g, "ac").success).toBe(false);
  });

  it("handles three alternatives", () => {
    const g = grammar("S")
      .rule("S", unordered(lit("a"), lit("b"), lit("c")))
      .build();
    expect(parse(g, "a").success).toBe(true);
    expect(parse(g, "b").success).toBe(true);
    expect(parse(g, "c").success).toBe(true);
    expect(parse(g, "d").success).toBe(false);
  });
});
