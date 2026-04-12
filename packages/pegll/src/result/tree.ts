import type { NormalizedGrammar } from "../grammar/types.js";
import { SlotTable } from "../slots/slots.js";
import { BSRSet, type BSREntry } from "../parser/bsr.js";

/** Parse tree node for a nonterminal */
export interface ParseNode {
  type: "node";
  rule: string;
  alt: number;
  children: ParseTreeChild[];
  start: number;
  end: number;
}

/** Parse tree leaf for a terminal */
export interface TokenNode {
  type: "token";
  terminal: string;
  value: string;
  start: number;
  end: number;
}

export type ParseTreeChild = ParseNode | TokenNode;

/**
 * Extract a parse tree from the BSR set.
 * Finds the best (longest) match of the start rule from position 0.
 */
export function extractTree(
  bsr: BSRSet,
  grammar: NormalizedGrammar,
  slotTable: SlotTable,
  input: string,
): ParseNode | null {
  const startMatches = bsr.getMatches(grammar.startRule, 0);
  if (startMatches.length === 0) return null;

  // Pick longest match
  let best = startMatches[0];
  for (let i = 1; i < startMatches.length; i++) {
    if (startMatches[i].right > best.right) best = startMatches[i];
  }

  return buildNode(best, bsr, grammar, slotTable, input);
}

function buildNode(
  entry: BSREntry,
  bsr: BSRSet,
  grammar: NormalizedGrammar,
  slotTable: SlotTable,
  input: string,
): ParseNode {
  const slot = slotTable.get(entry.slot);
  const rule = grammar.rules[slot.nt];
  const symbols = slot.symbols;

  const children: ParseTreeChild[] = [];

  if (symbols.length === 0) {
    // Empty rule (ε)
    return {
      type: "node",
      rule: rule.name,
      alt: slot.alt,
      children: [],
      start: entry.left,
      end: entry.right,
    };
  }

  if (symbols.length === 1) {
    // Single symbol: child spans [left, right]
    const child = buildChild(symbols[0], entry.left, entry.right, bsr, grammar, slotTable, input);
    if (child) children.push(child);
  } else if (symbols.length === 2) {
    // Two symbols: first spans [left, pivot], second spans [pivot, right]
    const child0 = buildChild(symbols[0], entry.left, entry.pivot, bsr, grammar, slotTable, input);
    const child1 = buildChild(symbols[1], entry.pivot, entry.right, bsr, grammar, slotTable, input);
    if (child0) children.push(child0);
    if (child1) children.push(child1);
  } else {
    // More than 2 symbols: reconstruct via intermediate BSR entries
    reconstructMulti(entry, symbols, bsr, grammar, slotTable, input, children);
  }

  return {
    type: "node",
    rule: rule.name,
    alt: slot.alt,
    children,
    start: entry.left,
    end: entry.right,
  };
}

function reconstructMulti(
  entry: BSREntry,
  symbols: readonly import("../grammar/types.js").Atom[],
  bsr: BSRSet,
  grammar: NormalizedGrammar,
  slotTable: SlotTable,
  input: string,
  children: ParseTreeChild[],
): void {
  const n = symbols.length;
  const slot = slotTable.get(entry.slot);

  // For n > 2 symbols, we need to find intermediate BSR entries
  // The end-of-rule BSR has (slot@pos=n, left, pivot_n-1, right)
  // We need to chain backwards through intermediate slots

  // Collect positions: positions[i] = start of symbol i, positions[n] = end
  const positions: number[] = Array.from({ length: n + 1 }, () => 0);
  positions[0] = entry.left;
  positions[n] = entry.right;

  // The pivot in the end-of-rule entry is where the last symbol started
  positions[n - 1] = entry.pivot;

  // Walk backwards through intermediate slot entries
  // Slot at pos=k has (slot, left, pivot_k-1, right_k)
  if (n > 2) {
    let currentLeft = entry.left;
    let currentPivot = entry.pivot;

    // For pos n (EoR), pivot = positions[n-1]
    // For pos n-1, we need to find BSR entry with same left extent
    for (let pos = n - 1; pos >= 2; pos--) {
      const intermediateSlotId = slotTable.getSlotId(slot.nt, slot.alt, pos);
      const entries = bsr.getSlotEntries(intermediateSlotId, currentLeft, currentPivot);
      if (entries.length > 0) {
        positions[pos - 1] = entries[0].pivot;
        currentPivot = entries[0].pivot;
      }
    }
  }

  // Now build children from positions
  for (let i = 0; i < n; i++) {
    const child = buildChild(
      symbols[i],
      positions[i],
      positions[i + 1],
      bsr,
      grammar,
      slotTable,
      input,
    );
    if (child) children.push(child);
  }
}

function buildChild(
  sym: import("../grammar/types.js").Atom,
  left: number,
  right: number,
  bsr: BSRSet,
  grammar: NormalizedGrammar,
  slotTable: SlotTable,
  input: string,
): ParseTreeChild | null {
  switch (sym.type) {
    case "terminal": {
      return {
        type: "token",
        terminal: grammar.terminalNames[sym.index],
        value: input.substring(left, right),
        start: left,
        end: right,
      };
    }

    case "nt": {
      const matches = bsr.getMatches(sym.index, left);
      const match = matches.find((m) => m.right === right);
      if (!match) return null;
      return buildNode(match, bsr, grammar, slotTable, input);
    }

    case "posLookahead":
    case "negLookahead": {
      // Lookaheads don't produce output in the tree
      // They assert but don't consume
      return null;
    }
  }
}
