import { describe, it, expect } from "vitest";
import { Lexer } from "../src/lexer/lexer.js";
import type { TerminalDef } from "../src/grammar/types.js";

describe("Lexer", () => {
  it("matches literals at position", () => {
    const terminals: TerminalDef[] = [
      { name: '"a"', pattern: /a/y, isLiteral: true },
      { name: '"b"', pattern: /b/y, isLiteral: true },
    ];
    const lex = new Lexer(terminals, "ab");

    const t0 = lex.tokensAt(0);
    expect(t0[0]).toBe(1); // 'a' matches at 0, right extent = 1
    expect(t0[1]).toBe(-1); // 'b' doesn't match at 0

    const t1 = lex.tokensAt(1);
    expect(t1[0]).toBe(-1); // 'a' doesn't match at 1
    expect(t1[1]).toBe(2); // 'b' matches at 1, right extent = 2
  });

  it("matches multi-char literals", () => {
    const terminals: TerminalDef[] = [{ name: '"hello"', pattern: /hello/y, isLiteral: true }];
    const lex = new Lexer(terminals, "hello world");

    const t0 = lex.tokensAt(0);
    expect(t0[0]).toBe(5);
  });

  it("matches character classes", () => {
    const terminals: TerminalDef[] = [
      { name: "digit", pattern: /[0-9]+/y, isLiteral: false },
      { name: "alpha", pattern: /[a-z]+/y, isLiteral: false },
    ];
    const lex = new Lexer(terminals, "abc123");

    const t0 = lex.tokensAt(0);
    expect(t0[0]).toBe(-1); // digit doesn't match at 0
    expect(t0[1]).toBe(3); // alpha matches 'abc'

    const t3 = lex.tokensAt(3);
    expect(t3[0]).toBe(6); // digit matches '123'
    expect(t3[1]).toBe(-1); // alpha doesn't match at 3
  });

  it("returns all matching tokens at same position", () => {
    const terminals: TerminalDef[] = [
      { name: "word", pattern: /[a-z]+/y, isLiteral: false },
      { name: '"if"', pattern: /if/y, isLiteral: true },
    ];
    const lex = new Lexer(terminals, "if");

    const t0 = lex.tokensAt(0);
    expect(t0[0]).toBe(2); // 'word' matches "if"
    expect(t0[1]).toBe(2); // '"if"' matches "if"
  });

  it("caches results", () => {
    const terminals: TerminalDef[] = [{ name: '"a"', pattern: /a/y, isLiteral: true }];
    const lex = new Lexer(terminals, "a");

    const t1 = lex.tokensAt(0);
    const t2 = lex.tokensAt(0);
    expect(t1).toBe(t2); // Same reference
  });

  it("handles end of input", () => {
    const terminals: TerminalDef[] = [{ name: '"a"', pattern: /a/y, isLiteral: true }];
    const lex = new Lexer(terminals, "a");

    const t1 = lex.tokensAt(1); // past end
    expect(t1[0]).toBe(-1);
  });
});
