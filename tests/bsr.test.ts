import { describe, it, expect } from "vitest";
import { grammar, ref, lit, seq, ordered } from "../src/grammar/builder.js";
import { normalize } from "../src/grammar/normalize.js";
import { SlotTable } from "../src/slots/slots.js";
import { BSRSet } from "../src/parser/bsr.js";

describe("BSRSet", () => {
  function makeBsr() {
    const g = grammar("S")
      .rule("S", ordered(seq(lit("a"), lit("b")), lit("c")))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);
    return { ng, st, bsr: new BSRSet(st) };
  }

  it("add and containsNt", () => {
    const { st, bsr } = makeBsr();
    // Simulate a complete match: find the EoR slot for first rule
    const eorSlot = st.slots.find((s) => s.nt === 0 && st.isEoR(s.id));
    expect(eorSlot).toBeDefined();

    bsr.add(eorSlot!.id, 0, 1, 2);
    expect(bsr.containsNt(0, 0, 2)).toBe(true);
    expect(bsr.containsNt(0, 0, 3)).toBe(false);
  });

  it("hasMatch returns true for existing matches", () => {
    const { st, bsr } = makeBsr();
    const eorSlot = st.slots.find((s) => s.nt === 0 && st.isEoR(s.id));
    bsr.add(eorSlot!.id, 0, 1, 2);
    expect(bsr.hasMatch(0, 0)).toBe(true);
    expect(bsr.hasMatch(0, 5)).toBe(false);
  });

  it("getMatches returns entries", () => {
    const { st, bsr } = makeBsr();
    const eorSlot = st.slots.find((s) => s.nt === 0 && st.isEoR(s.id));
    bsr.add(eorSlot!.id, 0, 1, 2);
    bsr.add(eorSlot!.id, 0, 0, 3);

    const matches = bsr.getMatches(0, 0);
    expect(matches).toHaveLength(2);
  });

  it("getMaxRight returns longest match", () => {
    const { st, bsr } = makeBsr();
    const eorSlot = st.slots.find((s) => s.nt === 0 && st.isEoR(s.id));
    bsr.add(eorSlot!.id, 0, 1, 2);
    bsr.add(eorSlot!.id, 0, 0, 5);

    expect(bsr.getMaxRight(0, 0)).toBe(5);
  });

  it("getMaxRight returns -1 for no match", () => {
    const { bsr } = makeBsr();
    expect(bsr.getMaxRight(0, 0)).toBe(-1);
  });

  it("deduplicates entries", () => {
    const { st, bsr } = makeBsr();
    const eorSlot = st.slots.find((s) => s.nt === 0 && st.isEoR(s.id));
    bsr.add(eorSlot!.id, 0, 1, 2);
    bsr.add(eorSlot!.id, 0, 1, 2); // duplicate

    expect(bsr.getAllEntries()).toHaveLength(1);
  });

  it("getAllEntries returns all added", () => {
    const { st, bsr } = makeBsr();
    const eorSlot = st.slots.find((s) => s.nt === 0 && st.isEoR(s.id));
    bsr.add(eorSlot!.id, 0, 1, 2);
    bsr.add(eorSlot!.id, 0, 0, 3);

    expect(bsr.getAllEntries()).toHaveLength(2);
  });

  it("getSlotEntries indexes by slot+left+right", () => {
    const { st, bsr } = makeBsr();
    // Add a non-EoR slot entry (intermediate)
    const midSlot = st.slots.find((s) => s.nt === 0 && s.pos === 1 && !s.isFailure);
    if (midSlot) {
      bsr.add(midSlot.id, 0, 0, 1);
      const entries = bsr.getSlotEntries(midSlot.id, 0, 1);
      expect(entries).toHaveLength(1);
    }
  });

  it("getSlotEntries returns empty for missing", () => {
    const { bsr } = makeBsr();
    expect(bsr.getSlotEntries(999, 0, 0)).toEqual([]);
  });

  it("getMatches returns empty for missing NT", () => {
    const { bsr } = makeBsr();
    expect(bsr.getMatches(999, 0)).toEqual([]);
  });
});
