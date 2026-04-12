import type { Atom, NormalizedGrammar, NormalizedRule } from "../grammar/types.js";

/** Grammar slot: a position (dot) within an alternate of a rule */
export interface Slot {
  id: number;
  /** Head nonterminal index */
  nt: number;
  /** Alternate index within rule */
  alt: number;
  /** Dot position (0 = start, symbols.length = end-of-rule) */
  pos: number;
  /** Symbols in this alternate */
  symbols: Atom[];
  /** Is this the failure alternate? (synthesized ∅) */
  isFailure: boolean;
  /** For unordered choice: is this a "pass" duplicate? (paper Fig 11) */
  isPassAlt: boolean;
}

export const FAIL = -1;

export class SlotTable {
  readonly slots: Slot[] = [];
  /** Map: "nt:alt:pos" → slot id */
  private lookup = new Map<string, number>();
  /** NT index → list of first-slot IDs for its alternates */
  private altStarts: number[][] = [];
  /** Slot ID → fail-target slot ID (next alternate's start, or failure slot) */
  readonly failTarget: number[] = [];
  /** Slot ID → the rule's failure slot ID */
  readonly ruleFailSlot: number[] = [];

  constructor(grammar: NormalizedGrammar) {
    this.altStarts = Array.from({ length: grammar.rules.length }, () => [] as number[]);
    this.buildSlots(grammar);
  }

  private addSlot(slot: Omit<Slot, "id">): number {
    const id = this.slots.length;
    const s = { ...slot, id } as Slot;
    this.slots.push(s);
    this.lookup.set(`${slot.nt}:${slot.alt}:${slot.pos}`, id);
    return id;
  }

  private buildSlots(grammar: NormalizedGrammar): void {
    for (let ri = 0; ri < grammar.rules.length; ri++) {
      const rule = grammar.rules[ri];
      if (rule.ordered) {
        this.buildOrderedSlots(ri, rule);
      } else {
        this.buildUnorderedSlots(ri, rule);
      }
    }
  }

  /**
   * Ordered choice: X := τ1 / τ2 / ... / τp / ∅
   * Fail of τi → start of τi+1. Fail of τp → failure slot.
   */
  private buildOrderedSlots(ntIdx: number, rule: NormalizedRule): void {
    const altStartIds: number[] = [];

    // Create slots for each alternate
    for (let ai = 0; ai < rule.alternates.length; ai++) {
      const alt = rule.alternates[ai];
      const startId = this.slots.length;
      altStartIds.push(startId);

      // Positions 0..symbols.length (inclusive for end-of-rule)
      for (let pos = 0; pos <= alt.symbols.length; pos++) {
        this.addSlot({
          nt: ntIdx,
          alt: ai,
          pos,
          symbols: alt.symbols,
          isFailure: false,
          isPassAlt: false,
        });
      }
    }

    // Add failure slot (synthesized ∅ alternate)
    const failSlotId = this.addSlot({
      nt: ntIdx,
      alt: rule.alternates.length,
      pos: 0,
      symbols: [],
      isFailure: true,
      isPassAlt: false,
    });

    // Set fail targets: alt[i] fails → alt[i+1] start; last alt fails → failure slot
    for (let ai = 0; ai < rule.alternates.length; ai++) {
      const alt = rule.alternates[ai];
      const nextStart = ai + 1 < rule.alternates.length ? altStartIds[ai + 1] : failSlotId;

      for (let pos = 0; pos <= alt.symbols.length; pos++) {
        const sid = altStartIds[ai] + pos;
        this.failTarget[sid] = nextStart;
        this.ruleFailSlot[sid] = failSlotId;
      }
    }
    this.failTarget[failSlotId] = failSlotId; // failure slot fails to itself
    this.ruleFailSlot[failSlotId] = failSlotId;

    this.altStarts[ntIdx] = [altStartIds[0]]; // Only first alternate for ordered choice
  }

  /**
   * Unordered choice (paper Figure 11):
   * Duplicate into fail/pass alternates.
   * Xfail:τ1 → on fail: Xfail:τ2, on match: rtn + goto Xpass:τ2
   * Xpass:τ2 → on fail: Xpass:τ3, on match: rtn + goto Xpass:τ3
   * ...
   * Xfail:τp → on fail: X:∅, on match: rtn
   */
  private buildUnorderedSlots(ntIdx: number, rule: NormalizedRule): void {
    const p = rule.alternates.length;
    // For unordered choice we also start with just the first fail-alternate
    // The pass/fail chaining happens through the slot processing logic

    const altStartIds: number[] = [];

    // Create all alternate slots (they're labeled with alt index)
    // Even indices = fail alternates, odd indices = pass alternates
    // Actually, let's keep it simpler: use isPassAlt flag
    for (let ai = 0; ai < p; ai++) {
      const alt = rule.alternates[ai];
      // Fail alternate
      const failStart = this.slots.length;
      altStartIds.push(failStart);
      for (let pos = 0; pos <= alt.symbols.length; pos++) {
        this.addSlot({
          nt: ntIdx,
          alt: ai * 2, // even = fail variant
          pos,
          symbols: alt.symbols,
          isFailure: false,
          isPassAlt: false,
        });
      }

      if (ai < p - 1) {
        // Pass alternate
        const passStart = this.slots.length;
        altStartIds.push(passStart);
        for (let pos = 0; pos <= alt.symbols.length; pos++) {
          this.addSlot({
            nt: ntIdx,
            alt: ai * 2 + 1, // odd = pass variant
            pos,
            symbols: alt.symbols,
            isFailure: false,
            isPassAlt: true,
          });
        }
      }
    }

    // Failure slot
    const failSlotId = this.addSlot({
      nt: ntIdx,
      alt: p * 2,
      pos: 0,
      symbols: [],
      isFailure: true,
      isPassAlt: false,
    });

    // Set fail targets for each alternate
    // Fail-alternate[i] fails → next fail-alternate[i+1] (or failure slot)
    // Pass-alternate[i] fails → next pass-alternate[i+1] (or nothing - just continues)
    for (let i = 0; i < altStartIds.length; i++) {
      const start = altStartIds[i];
      const slotAtStart = this.slots[start];
      const symbolCount = slotAtStart.symbols.length;
      const nextFail = i + 1 < altStartIds.length ? altStartIds[i + 1] : failSlotId;

      for (let pos = 0; pos <= symbolCount; pos++) {
        this.failTarget[start + pos] = nextFail;
        this.ruleFailSlot[start + pos] = failSlotId;
      }
    }
    this.failTarget[failSlotId] = failSlotId;
    this.ruleFailSlot[failSlotId] = failSlotId;

    // For unordered: start with first fail-alternate
    this.altStarts[ntIdx] = [altStartIds[0]];
  }

  get(id: number): Slot {
    return this.slots[id];
  }

  getSlotId(nt: number, alt: number, pos: number): number {
    const key = `${nt}:${alt}:${pos}`;
    const id = this.lookup.get(key);
    if (id === undefined) throw new Error(`Slot not found: ${key}`);
    return id;
  }

  /** Get the first-slot IDs to enqueue for addNt */
  getAltStarts(nt: number): number[] {
    return this.altStarts[nt] ?? [];
  }

  isEoR(id: number): boolean {
    const s = this.slots[id];
    return s.pos === s.symbols.length && !s.isFailure;
  }

  nextSlot(id: number): number {
    return id + 1; // slots are laid out sequentially within an alternate
  }

  currentSymbol(id: number): Atom | undefined {
    const s = this.slots[id];
    return s.symbols[s.pos];
  }

  /** Debug: format slot as string like "X := a · b c" */
  format(id: number, ntNames: string[], termNames: string[]): string {
    const s = this.slots[id];
    if (s.isFailure) return `${ntNames[s.nt]} := · ∅`;
    const parts = s.symbols.map((sym) => {
      switch (sym.type) {
        case "nt":
          return ntNames[sym.index];
        case "terminal":
          return termNames[sym.index];
        case "posLookahead":
          return `&${ntNames[sym.ntIndex]}`;
        case "negLookahead":
          return `!${ntNames[sym.ntIndex]}`;
      }
    });
    parts.splice(s.pos, 0, "·");
    return `${ntNames[s.nt]} := ${parts.join(" ")}`;
  }
}
