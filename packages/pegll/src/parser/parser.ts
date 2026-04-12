import type { Grammar, NormalizedGrammar } from "../grammar/types.js";
import { normalize } from "../grammar/normalize.js";
import { SlotTable, FAIL } from "../slots/slots.js";
import { FirstSets } from "../firstfollow/firstfollow.js";
import { Lexer, type TokenSet } from "../lexer/lexer.js";
import { DescriptorSets } from "./descriptors.js";
import { FailCRF } from "./crf.js";
import { BSRSet } from "./bsr.js";

export interface ParseError {
  position: number;
  message: string;
  expected: string[];
  found: string;
}

export interface ParseResult {
  success: boolean;
  /** Rightmost position matched by the start rule from position 0 */
  rightExtent: number;
  errors: ParseError[];
  bsr: BSRSet;
  grammar: NormalizedGrammar;
  slotTable: SlotTable;
}

/**
 * Parse input using the PEGLL algorithm (paper Figures 2-9).
 *
 * Uses the FailCRF approach: ordered choice is handled during parsing
 * via match/fail edges in the CRF. addNt only enqueues the first alternate.
 */
export function parse(grammar: Grammar, input: string): ParseResult {
  const ng = normalize(grammar);
  return parseNormalized(ng, input);
}

export function parseNormalized(ng: NormalizedGrammar, input: string): ParseResult {
  const slotTable = new SlotTable(ng);
  const firstSets = new FirstSets(ng, slotTable);
  const lexer = new Lexer(ng.terminals, input);

  const desc = new DescriptorSets();
  const crf = new FailCRF();
  const bsr = new BSRSet(slotTable);
  const popped = new Map<string, boolean>(); // key → exists
  const errors: ParseError[] = [];

  function poppedKey(nt: number, k: number, h: number): string {
    return `${nt}:${k}:${h}`;
  }

  function getPoppedMatches(nt: number, k: number): number[] {
    const results: number[] = [];
    // Scan popped cache for all (nt, k, h) where h != FAIL
    // This is O(n) per call; could optimize with an index if needed
    for (const key of popped.keys()) {
      const parts = key.split(":");
      if (parseInt(parts[0]) === nt && parseInt(parts[1]) === k) {
        const h = parseInt(parts[2]);
        if (h !== FAIL) results.push(h);
      }
    }
    return results;
  }

  function getPoppedFails(nt: number, k: number): boolean {
    return popped.has(poppedKey(nt, k, FAIL));
  }

  // --- Paper Figure 8: Descriptor queue management ---

  function addNt(nt: number, i: number): void {
    // Only enqueue the first alternate (paper's approach for ordered choice)
    const starts = slotTable.getAltStarts(nt);
    for (const startSlot of starts) {
      desc.addDesc(startSlot, i, i);
    }
  }

  function addDesc(slot: number, k: number, i: number): void {
    desc.addDesc(slot, k, i);
  }

  function addMatch(L: number, i: number, j: number, h: number): void {
    // Add BSR entry
    bsr.add(L, i, j, h);

    // If there is a lookahead expression before the dot in L,
    // don't advance input position
    const slot = slotTable.get(L);
    const prevPos = slot.pos - 1;
    if (prevPos >= 0) {
      const prevSym = slot.symbols[prevPos];
      if (prevSym.type === "posLookahead" || prevSym.type === "negLookahead") {
        addDesc(L, i, j); // position stays at j (before the lookahead's NT started)
        return;
      }
    }
    addDesc(L, i, h);
  }

  function addFail(L: number, i: number, j: number): void {
    const slot = slotTable.get(L);
    const prevPos = slot.pos - 1;
    if (prevPos >= 0) {
      const prevSym = slot.symbols[prevPos];
      if (prevSym.type === "posLookahead" || prevSym.type === "negLookahead") {
        addDesc(L, i, j); // position stays at j
        return;
      }
    }
    addDesc(L, i, i); // reset to call site
  }

  // --- Paper Figure 7: call and rtn ---

  function call(Lm: number, Lf: number, X: number, i: number, j: number): void {
    const isNew = crf.ensureCluster(X, j);

    if (isNew) {
      crf.addMatchEdge(X, j, Lm, i);
      crf.addFailEdge(X, j, Lf, i);
      addNt(X, j);
    } else {
      // Match edge
      if (crf.addMatchEdge(X, j, Lm, i)) {
        for (const h of getPoppedMatches(X, j)) {
          addMatch(Lm, i, j, h);
        }
      }
      // Fail edge
      if (crf.addFailEdge(X, j, Lf, i)) {
        if (getPoppedFails(X, j)) {
          addFail(Lf, i, j);
        }
      }
    }
  }

  function rtn(X: number, j: number, h: number): void {
    const pk = poppedKey(X, j, h);
    if (popped.has(pk)) return;
    popped.set(pk, true);

    if (h !== FAIL) {
      // Propagate through match edges
      for (const edge of crf.getMatchEdges(X, j)) {
        addMatch(edge.slot, edge.pos, j, h);
      }
    } else {
      // Propagate through fail edges
      for (const edge of crf.getFailEdges(X, j)) {
        addFail(edge.slot, edge.pos, j);
      }
    }
  }

  // --- Paper Figure 9: testSelect ---

  function testSelect(slotId: number, tokens: TokenSet, cI: number): number {
    let best = -1;

    // If the remaining symbols from this slot can derive ε, then cI is valid
    if (firstSets.isSlotNullable(slotId)) {
      best = cI;
    }

    // Check each terminal in FIRST set
    const first = firstSets.firstOfSlot(slotId);
    for (const termIdx of first) {
      const rext = tokens[termIdx];
      if (rext > best) {
        best = rext;
      }
    }

    return best; // -1 means no match
  }

  // --- Paper Figure 2: Main parse loop ---

  addNt(ng.startRule, 0);

  while (!desc.isEmpty()) {
    const d = desc.remove()!;
    const slotId = d.slot;
    const cU = d.k;
    let cI = d.i;
    const slot = slotTable.get(slotId);

    // Handle failure slot (synthesized ∅)
    if (slot.isFailure) {
      rtn(slot.nt, cU, FAIL);
      continue;
    }

    // End of rule: add BSR entry and return match
    if (slotTable.isEoR(slotId)) {
      // Add BSR entry for this complete match (paper Figure 4: T ← T ∪ (X::=α·, cU, pivot, cI))
      // For empty rules (symbols.length = 0): pivot = cI
      // For non-empty rules: the BSR was already added by addMatch, but we
      // need to ensure the EoR entry exists for symbols.length <= 1
      if (slot.symbols.length === 0) {
        bsr.add(slotId, cU, cI, cI);
      }

      // For unordered choice pass alternates: rtn then continue to next pass-alt
      if (slot.isPassAlt) {
        rtn(slot.nt, cU, cI);
        const nextAlt = slotTable.failTarget[slotId];
        if (nextAlt !== undefined && !slotTable.get(nextAlt).isFailure) {
          addDesc(nextAlt, cU, cU);
        }
        continue;
      }

      rtn(slot.nt, cU, cI);

      // For unordered fail-alternates that succeed: enqueue next pass-alternate
      if (!slot.isPassAlt && !slotTable.get(slotId).isFailure) {
        const rule = ng.rules[slot.nt];
        if (!rule.ordered) {
          const failTarget = slotTable.failTarget[slotId];
          if (failTarget !== undefined && !slotTable.get(failTarget).isFailure) {
            addDesc(failTarget, cU, cU);
          }
        }
      }
      continue;
    }

    // --- Process sequence position (Figures 5-6) ---
    const tokens = lexer.tokensAt(cI);
    const sym = slot.symbols[slot.pos];

    switch (sym.type) {
      case "terminal": {
        // Terminal match: check token set
        const rext = tokens[sym.index];
        if (rext < 0) {
          // Terminal doesn't match → fail to next alternate
          processFailure(slotId, cU);
          break;
        }
        // Match: add BSR entry for next slot, advance position
        const nextId = slotTable.nextSlot(slotId);
        bsr.add(nextId, cU, cI, rext);

        // If next slot is end of rule, directly handle it
        if (slotTable.isEoR(nextId)) {
          addDesc(nextId, cU, rext);
        } else {
          // Continue sequence: need testSelect for remaining
          const nextTokens = lexer.tokensAt(rext);
          const r = testSelect(nextId, nextTokens, rext);
          if (r >= 0) {
            addDesc(nextId, cU, rext);
          } else {
            processFailure(slotId, cU);
          }
        }
        break;
      }

      case "nt": {
        // Nonterminal: call into CRF
        const nextSlot = slotTable.nextSlot(slotId); // match return slot
        const failSlot = slotTable.failTarget[slotId]; // fail return slot
        call(nextSlot, failSlot, sym.index, cU, cI);
        break;
      }

      case "posLookahead": {
        // Positive lookahead: &X — match if X matches, don't consume
        const nextSlot = slotTable.nextSlot(slotId);
        const failSlot = slotTable.failTarget[slotId];
        call(nextSlot, failSlot, sym.ntIndex, cU, cI);
        break;
      }

      case "negLookahead": {
        // Negative lookahead: !X — match if X fails, don't consume
        // Swap match and fail! (paper Figure 6: call(Lf, X::=α!Y·β, Y, cU, cI))
        const nextSlot = slotTable.nextSlot(slotId);
        const failSlot = slotTable.failTarget[slotId];
        call(failSlot, nextSlot, sym.ntIndex, cU, cI);
        break;
      }
    }
  }

  function processFailure(slotId: number, cU: number): void {
    const failTarget = slotTable.failTarget[slotId];
    if (failTarget !== undefined) {
      addDesc(failTarget, cU, cU);
    }
  }

  // Check result
  const maxRight = bsr.getMaxRight(ng.startRule, 0);
  const success = maxRight >= 0;

  return {
    success,
    rightExtent: maxRight,
    errors,
    bsr,
    grammar: ng,
    slotTable,
  };
}
