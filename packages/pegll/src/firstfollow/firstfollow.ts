import type { Atom, NormalizedGrammar } from "../grammar/types.js";
import type { SlotTable } from "../slots/slots.js";

/** Epsilon marker for nullable symbols */
export const EPSILON = -1;

/**
 * FIRST set computation using iterative fixed-point (Dragon Book algorithm).
 * Also computes nullability for each slot position.
 */
export class FirstSets {
  /** firstOfNt[ntIndex] = set of terminal indices that can start this NT */
  private firstOfNt: Set<number>[];
  /** nullableNt[ntIndex] = true if NT can derive ε */
  private nullableNt: boolean[];
  /** Cached first sets per slot ID */
  private slotFirstCache: Map<number, Set<number>> = new Map();
  /** Cached nullability per slot ID */
  private slotNullableCache: Map<number, boolean> = new Map();

  constructor(
    private grammar: NormalizedGrammar,
    private slotTable: SlotTable,
  ) {
    this.firstOfNt = Array.from({ length: grammar.rules.length }, () => new Set<number>());
    this.nullableNt = Array.from({ length: grammar.rules.length }, () => false);
    this.compute();
  }

  private compute(): void {
    // Iterative fixed-point
    let changed = true;
    while (changed) {
      changed = false;
      for (let ri = 0; ri < this.grammar.rules.length; ri++) {
        const rule = this.grammar.rules[ri];
        for (const alt of rule.alternates) {
          // Check if this alternate is nullable
          const altNullable = alt.symbols.every((s) => this.isAtomNullable(s));
          if (altNullable && !this.nullableNt[ri]) {
            this.nullableNt[ri] = true;
            changed = true;
          }

          // Add FIRST of this alternate to FIRST of the NT
          for (const sym of alt.symbols) {
            const f = this.firstOfAtom(sym);
            for (const t of f) {
              if (t !== EPSILON && !this.firstOfNt[ri].has(t)) {
                this.firstOfNt[ri].add(t);
                changed = true;
              }
            }
            if (!this.isAtomNullable(sym)) break;
          }
        }
      }
    }
  }

  private isAtomNullable(atom: Atom): boolean {
    switch (atom.type) {
      case "terminal":
        return false;
      case "nt":
        return this.nullableNt[atom.index];
      case "posLookahead":
      case "negLookahead":
        // Lookaheads don't consume input, but they can fail.
        // For FIRST set purposes, they are "transparent" - we look past them.
        // They are nullable in the sense that they consume no input on success.
        return true;
    }
  }

  private firstOfAtom(atom: Atom): Set<number> {
    switch (atom.type) {
      case "terminal":
        return new Set([atom.index]);
      case "nt":
        return this.firstOfNt[atom.index];
      case "posLookahead":
        return this.firstOfNt[atom.ntIndex];
      case "negLookahead":
        // Negative lookahead doesn't constrain what can follow
        return new Set();
    }
  }

  /** Get FIRST set for the remaining symbols starting at a slot position */
  firstOfSlot(slotId: number): Set<number> {
    const cached = this.slotFirstCache.get(slotId);
    if (cached) return cached;

    const slot = this.slotTable.get(slotId);
    const result = new Set<number>();

    for (let i = slot.pos; i < slot.symbols.length; i++) {
      const sym = slot.symbols[i];
      for (const t of this.firstOfAtom(sym)) {
        if (t !== EPSILON) result.add(t);
      }
      if (!this.isAtomNullable(sym)) break;
    }

    this.slotFirstCache.set(slotId, result);
    return result;
  }

  /** Check if the remaining symbols from a slot position can derive ε */
  isSlotNullable(slotId: number): boolean {
    const cached = this.slotNullableCache.get(slotId);
    if (cached !== undefined) return cached;

    const slot = this.slotTable.get(slotId);
    const nullable = slot.symbols.slice(slot.pos).every((s) => this.isAtomNullable(s));

    this.slotNullableCache.set(slotId, nullable);
    return nullable;
  }

  /** Check if an NT is nullable */
  isNtNullable(ntIndex: number): boolean {
    return this.nullableNt[ntIndex];
  }

  /** Get FIRST set for an NT */
  firstOfNtSet(ntIndex: number): Set<number> {
    return this.firstOfNt[ntIndex];
  }
}
