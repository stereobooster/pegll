import type { SlotTable } from "../slots/slots.js";

/**
 * BSR (Binary Subtree Representation) set.
 * Stores parse results as 4-tuples: (slot, leftExtent, pivot, rightExtent).
 *
 * A BSR entry (X ::= αθ·β, i, j, k) means:
 *   - NT X matched up to symbol θ
 *   - i = where X started matching
 *   - j = where θ started matching
 *   - k = where θ finished matching
 *   - If β = ε (end of rule), this is a complete match of X
 */
export interface BSREntry {
  slot: number;
  left: number;
  pivot: number;
  right: number;
}

export class BSRSet {
  private entries = new Set<string>();
  private entriesList: BSREntry[] = [];
  /** NT index → list of complete BSR entries (end-of-rule) */
  private ntEntries = new Map<string, BSREntry[]>();
  /** Slot-based index for traversal */
  private slotEntries = new Map<string, BSREntry[]>();

  constructor(private slotTable: SlotTable) {}

  private key(slot: number, left: number, pivot: number, right: number): string {
    return `${slot}:${left}:${pivot}:${right}`;
  }

  add(slot: number, left: number, pivot: number, right: number): void {
    const k = this.key(slot, left, pivot, right);
    if (this.entries.has(k)) return;
    this.entries.add(k);

    const entry: BSREntry = { slot, left, pivot, right };
    this.entriesList.push(entry);

    // Index by slot
    const slotKey = `${slot}:${left}:${right}`;
    let slotList = this.slotEntries.get(slotKey);
    if (!slotList) {
      slotList = [];
      this.slotEntries.set(slotKey, slotList);
    }
    slotList.push(entry);

    // If this is end-of-rule, index by NT
    if (this.slotTable.isEoR(slot)) {
      const s = this.slotTable.get(slot);
      const ntKey = `${s.nt}:${left}`;
      let ntList = this.ntEntries.get(ntKey);
      if (!ntList) {
        ntList = [];
        this.ntEntries.set(ntKey, ntList);
      }
      ntList.push(entry);
    }
  }

  /** Check if NT has a complete match starting at left, ending at right */
  containsNt(nt: number, left: number, right: number): boolean {
    const ntList = this.ntEntries.get(`${nt}:${left}`);
    if (!ntList) return false;
    return ntList.some((e) => e.right === right);
  }

  /** Check if NT has any complete match starting at left */
  hasMatch(nt: number, left: number): boolean {
    return this.ntEntries.has(`${nt}:${left}`);
  }

  /** Get all complete matches of NT starting at left */
  getMatches(nt: number, left: number): BSREntry[] {
    return this.ntEntries.get(`${nt}:${left}`) ?? [];
  }

  /** Get max right extent of NT starting at left */
  getMaxRight(nt: number, left: number): number {
    const matches = this.getMatches(nt, left);
    if (matches.length === 0) return -1;
    return Math.max(...matches.map((e) => e.right));
  }

  /** Get all entries */
  getAllEntries(): BSREntry[] {
    return this.entriesList;
  }

  /** Get entries matching a specific slot and left extent */
  getSlotEntries(slot: number, left: number, right: number): BSREntry[] {
    return this.slotEntries.get(`${slot}:${left}:${right}`) ?? [];
  }
}
