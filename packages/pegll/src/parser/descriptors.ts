/**
 * Descriptor: a triple (slot, k, i) where:
 *   slot = grammar slot index
 *   k = cluster position (cU - where the current rule started)
 *   i = current input position (cI)
 */
export interface Descriptor {
  slot: number;
  k: number;
  i: number;
}

/**
 * Descriptor sets: R (working queue) and U (seen cache).
 * R is a stack (LIFO). U is a set for O(1) deduplication.
 */
export class DescriptorSets {
  private R: Descriptor[] = [];
  private U = new Set<string>();

  /** Add descriptor if not already seen. Returns true if added. */
  addDesc(slot: number, k: number, i: number): boolean {
    const key = `${slot}:${k}:${i}`;
    if (this.U.has(key)) return false;
    this.U.add(key);
    this.R.push({ slot, k, i });
    return true;
  }

  /** Remove and return next descriptor, or null if empty */
  remove(): Descriptor | null {
    if (this.R.length === 0) return null;
    return this.R.pop()!;
  }

  isEmpty(): boolean {
    return this.R.length === 0;
  }
}
