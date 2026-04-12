import { describe, it, expect } from "vitest";
import { Lexer } from "../src/lexer/lexer.js";
import type { TerminalDef } from "../src/grammar/types.js";

describe("Lexer - extra coverage", () => {
  it("getInput returns the input string", () => {
    const lex = new Lexer([], "hello");
    expect(lex.getInput()).toBe("hello");
  });

  it("length returns input length", () => {
    const lex = new Lexer([], "abc");
    expect(lex.length).toBe(3);
  });

  it("substring extracts a slice", () => {
    const lex = new Lexer([], "hello world");
    expect(lex.substring(0, 5)).toBe("hello");
  });

  it("handles non-sticky regex by adding y flag", () => {
    const terminals: TerminalDef[] = [{ name: "word", pattern: /[a-z]+/, isLiteral: false }];
    const lex = new Lexer(terminals, "abc");
    const t = lex.tokensAt(0);
    expect(t[0]).toBe(3);
  });

  it("returns -1 for all tokens at out-of-bounds negative position", () => {
    const terminals: TerminalDef[] = [{ name: '"a"', pattern: /a/y, isLiteral: true }];
    const lex = new Lexer(terminals, "a");
    const t = lex.tokensAt(-1);
    expect(t[0]).toBe(-1);
  });

  it("handles empty input", () => {
    const terminals: TerminalDef[] = [{ name: '"a"', pattern: /a/y, isLiteral: true }];
    const lex = new Lexer(terminals, "");
    const t = lex.tokensAt(0);
    expect(t[0]).toBe(-1);
  });
});
