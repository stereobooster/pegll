import { describe, it, expect } from "vitest";
import {
  grammar,
  ref,
  lit,
  seq,
  ordered,
  charClass,
  zeroOrMore,
  oneOrMore,
  optional,
  negLookahead,
} from "../src/grammar/builder.js";
import { parse } from "../src/parser/parser.js";
import { extractTree } from "../src/result/tree.js";

/**
 * JSON grammar (simplified, no whitespace handling).
 * Demonstrates: ordered choice, repetition, nested structures, char classes.
 */
function jsonGrammar() {
  return grammar("Value")
    .rule(
      "Value",
      ordered(
        ref("Object"),
        ref("Array"),
        ref("String"),
        ref("Number"),
        lit("true"),
        lit("false"),
        lit("null"),
      ),
    )
    .rule("Object", ordered(seq(lit("{"), ref("Members"), lit("}")), seq(lit("{"), lit("}"))))
    .rule("Members", ordered(seq(ref("Pair"), lit(","), ref("Members")), ref("Pair")))
    .rule("Pair", seq(ref("String"), lit(":"), ref("Value")))
    .rule("Array", ordered(seq(lit("["), ref("Elements"), lit("]")), seq(lit("["), lit("]"))))
    .rule("Elements", ordered(seq(ref("Value"), lit(","), ref("Elements")), ref("Value")))
    .rule("String", seq(lit('"'), zeroOrMore(charClass('^"')), lit('"')))
    .rule("Number", seq(optional(lit("-")), oneOrMore(charClass("0-9"))))
    .build();
}

describe("JSON parser", () => {
  const g = jsonGrammar();

  it("parses null", () => {
    const r = parse(g, "null");
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(4);
  });

  it("parses true", () => {
    const r = parse(g, "true");
    expect(r.success).toBe(true);
  });

  it("parses false", () => {
    const r = parse(g, "false");
    expect(r.success).toBe(true);
  });

  it("parses number", () => {
    const r = parse(g, "42");
    expect(r.success).toBe(true);
  });

  it("parses negative number", () => {
    const r = parse(g, "-7");
    expect(r.success).toBe(true);
  });

  it("parses string", () => {
    const r = parse(g, '"hello"');
    expect(r.success).toBe(true);
    expect(r.rightExtent).toBe(7);
  });

  it("parses empty string", () => {
    const r = parse(g, '""');
    expect(r.success).toBe(true);
  });

  it("parses empty object", () => {
    const r = parse(g, "{}");
    expect(r.success).toBe(true);
  });

  it("parses object with one pair", () => {
    const r = parse(g, '{"a":1}');
    expect(r.success).toBe(true);
  });

  it("parses object with multiple pairs", () => {
    const r = parse(g, '{"a":1,"b":2}');
    expect(r.success).toBe(true);
  });

  it("parses empty array", () => {
    const r = parse(g, "[]");
    expect(r.success).toBe(true);
  });

  it("parses array with values", () => {
    const r = parse(g, "[1,2,3]");
    expect(r.success).toBe(true);
  });

  it("parses nested structures", () => {
    const r = parse(g, '{"a":[1,2],"b":{"c":3}}');
    expect(r.success).toBe(true);
  });

  it("parses array of objects", () => {
    const r = parse(g, '[{"a":1},{"b":2}]');
    expect(r.success).toBe(true);
  });

  it("extracts parse tree", () => {
    const input = '{"x":42}';
    const r = parse(g, input);
    expect(r.success).toBe(true);

    const tree = extractTree(r.bsr, r.grammar, r.slotTable, input);
    expect(tree).not.toBeNull();
    expect(tree!.rule).toBe("Value");
  });

  it("fails on invalid JSON", () => {
    expect(parse(g, "{").success).toBe(false);
    expect(parse(g, "[,]").success).toBe(false);
  });
});
