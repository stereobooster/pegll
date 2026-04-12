import { describe, it, expect } from "vitest";
import {
  grammar,
  ref,
  lit,
  seq,
  ordered,
  posLookahead,
  negLookahead,
} from "../src/grammar/builder.js";
import { parse } from "../src/parser/parser.js";

describe("parser - lookahead", () => {
  it("positive lookahead succeeds without consuming", () => {
    // S <- &'a' 'a' 'b'
    // Matches "ab" — the &'a' checks but doesn't consume
    const g = grammar("S")
      .rule("S", seq(posLookahead(lit("a")), lit("a"), lit("b")))
      .build();

    const r = parse(g, "ab");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(2);
  });

  it("positive lookahead fails when inner fails", () => {
    const g = grammar("S")
      .rule("S", seq(posLookahead(lit("a")), lit("a"), lit("b")))
      .build();

    const r = parse(g, "cb");
    expect(r.success).toBe(false);
  });

  it("negative lookahead succeeds when inner fails", () => {
    // S <- !'b' 'a'
    // Matches "a" — !b succeeds because 'b' doesn't match at position 0
    const g = grammar("S")
      .rule("S", seq(negLookahead(lit("b")), lit("a")))
      .build();

    const r = parse(g, "a");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(1);
  });

  it("negative lookahead fails when inner succeeds", () => {
    const g = grammar("S")
      .rule("S", seq(negLookahead(lit("b")), lit("b")))
      .build();

    const r = parse(g, "b");
    expect(r.success).toBe(false);
  });

  it("lookahead with ordered choice", () => {
    // S <- &'a' 'a' 'b' / 'c' 'd'
    const g = grammar("S")
      .rule("S", ordered(seq(posLookahead(lit("a")), lit("a"), lit("b")), seq(lit("c"), lit("d"))))
      .build();

    expect(parse(g, "ab").success).toBe(true);
    expect(parse(g, "cd").success).toBe(true);
    expect(parse(g, "cb").success).toBe(false);
  });
});
