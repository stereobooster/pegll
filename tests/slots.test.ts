import { describe, it, expect } from "vitest";
import {
  grammar,
  ref,
  lit,
  seq,
  ordered,
  unordered,
  posLookahead,
  negLookahead,
} from "../src/grammar/builder.js";
import { normalize } from "../src/grammar/normalize.js";
import { SlotTable } from "../src/slots/slots.js";

describe("SlotTable", () => {
  it("generates slots for ordered choice", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b")))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    // S has 2 alternates + 1 failure slot
    // Alt 0: pos 0, 1 (2 slots)
    // Alt 1: pos 0, 1 (2 slots)
    // Failure: pos 0 (1 slot)
    expect(st.slots.length).toBeGreaterThanOrEqual(5);

    // First alternate starts at altStarts
    const starts = st.getAltStarts(0);
    expect(starts).toHaveLength(1); // only first alt for ordered

    const firstSlot = st.get(starts[0]);
    expect(firstSlot.nt).toBe(0);
    expect(firstSlot.alt).toBe(0);
    expect(firstSlot.pos).toBe(0);
  });

  it("generates slots for unordered choice", () => {
    const g = grammar("S")
      .rule("S", unordered(lit("a"), lit("b")))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    // Unordered with 2 alts creates fail/pass duplicates
    const starts = st.getAltStarts(0);
    expect(starts).toHaveLength(1); // starts with first fail-alternate

    // Should have pass alternates marked
    const passSlots = st.slots.filter((s) => s.isPassAlt);
    expect(passSlots.length).toBeGreaterThan(0);
  });

  it("fail targets chain correctly for ordered choice", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b"), lit("c")))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const start0 = st.getAltStarts(0)[0];
    // Fail of alt 0 should go to alt 1's start
    const failTarget0 = st.failTarget[start0];
    const failSlot = st.get(failTarget0);
    expect(failSlot.alt).toBe(1);
    expect(failSlot.pos).toBe(0);

    // Fail of alt 1 should go to alt 2's start
    const failTarget1 = st.failTarget[failTarget0];
    const failSlot1 = st.get(failTarget1);
    expect(failSlot1.alt).toBe(2);

    // Fail of alt 2 should go to failure slot
    const failTarget2 = st.failTarget[failTarget1];
    const failureSlot = st.get(failTarget2);
    expect(failureSlot.isFailure).toBe(true);
  });

  it("isEoR works correctly", () => {
    const g = grammar("S")
      .rule("S", seq(lit("a"), lit("b")))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const start = st.getAltStarts(0)[0];
    expect(st.isEoR(start)).toBe(false); // pos 0
    expect(st.isEoR(start + 1)).toBe(false); // pos 1
    expect(st.isEoR(start + 2)).toBe(true); // pos 2 = end
  });

  it("nextSlot increments", () => {
    const g = grammar("S").rule("S", lit("a")).build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const start = st.getAltStarts(0)[0];
    expect(st.nextSlot(start)).toBe(start + 1);
  });

  it("currentSymbol returns correct atom", () => {
    const g = grammar("S")
      .rule("S", seq(lit("a"), ref("S")))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const start = st.getAltStarts(0)[0];
    const sym0 = st.currentSymbol(start);
    expect(sym0).toBeDefined();
    expect(sym0!.type).toBe("terminal");

    const sym1 = st.currentSymbol(start + 1);
    expect(sym1).toBeDefined();
    expect(sym1!.type).toBe("nt");
  });

  it("getSlotId looks up by nt/alt/pos", () => {
    const g = grammar("S").rule("S", lit("a")).build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const id = st.getSlotId(0, 0, 0);
    expect(st.get(id).nt).toBe(0);
    expect(st.get(id).alt).toBe(0);
    expect(st.get(id).pos).toBe(0);
  });

  it("getSlotId throws for missing slot", () => {
    const g = grammar("S").rule("S", lit("a")).build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    expect(() => st.getSlotId(99, 99, 99)).toThrow("Slot not found");
  });

  it("getAltStarts returns empty for unknown NT", () => {
    const g = grammar("S").rule("S", lit("a")).build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    expect(st.getAltStarts(999)).toEqual([]);
  });

  it("format produces readable string", () => {
    const g = grammar("S")
      .rule("S", seq(ref("A"), lit("x")))
      .rule("A", lit("a"))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const start = st.getAltStarts(ng.startRule)[0];
    const formatted = st.format(start, ng.ntNames, ng.terminalNames);
    expect(formatted).toContain("S");
    expect(formatted).toContain("·");
  });

  it("format handles failure slot", () => {
    const g = grammar("S")
      .rule("S", ordered(lit("a"), lit("b")))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const failureSlot = st.slots.find((s) => s.isFailure);
    expect(failureSlot).toBeDefined();
    const formatted = st.format(failureSlot!.id, ng.ntNames, ng.terminalNames);
    expect(formatted).toContain("∅");
  });

  it("format handles lookahead symbols", () => {
    const g = grammar("S")
      .rule("S", seq(posLookahead(lit("a")), negLookahead(lit("b"))))
      .build();
    const ng = normalize(g);
    const st = new SlotTable(ng);

    const start = st.getAltStarts(ng.startRule)[0];
    const formatted = st.format(start, ng.ntNames, ng.terminalNames);
    expect(formatted).toContain("&");
    expect(formatted).toContain("!");
  });
});
