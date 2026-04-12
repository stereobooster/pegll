/**
 * FailCRF: Call-Return Forest with match and fail edges.
 *
 * The key innovation of PEGLL (paper Section 4, Figure 7).
 * Cluster nodes represent (nonterminal, input position) pairs.
 * CRF nodes represent (grammar slot, input position) pairs.
 * Edges are labeled 'match' or 'fail'.
 */

export interface CRFEdgeTarget {
  slot: number;
  pos: number;
}

interface ClusterData {
  matchEdges: CRFEdgeTarget[];
  failEdges: CRFEdgeTarget[];
}

export class FailCRF {
  /** cluster key → edges. Cluster key encodes (nt, position). */
  private clusters = new Map<string, ClusterData>();
  /** Track which match edges exist for dedup */
  private matchEdgeSet = new Set<string>();
  /** Track which fail edges exist for dedup */
  private failEdgeSet = new Set<string>();

  private clusterKey(nt: number, pos: number): string {
    return `${nt}:${pos}`;
  }

  private edgeKey(clusterKey: string, slot: number, pos: number, type: "m" | "f"): string {
    return `${clusterKey}>${slot}:${pos}:${type}`;
  }

  /**
   * Get or create a cluster node. Returns true if newly created.
   */
  ensureCluster(nt: number, pos: number): boolean {
    const key = this.clusterKey(nt, pos);
    if (this.clusters.has(key)) return false;
    this.clusters.set(key, { matchEdges: [], failEdges: [] });
    return true;
  }

  /**
   * Add a match edge from cluster (nt, j) to CRF node (slot, i).
   * Returns true if newly added.
   */
  addMatchEdge(nt: number, j: number, slot: number, i: number): boolean {
    const cKey = this.clusterKey(nt, j);
    const eKey = this.edgeKey(cKey, slot, i, "m");
    if (this.matchEdgeSet.has(eKey)) return false;
    this.matchEdgeSet.add(eKey);
    const cluster = this.clusters.get(cKey)!;
    cluster.matchEdges.push({ slot, pos: i });
    return true;
  }

  /**
   * Add a fail edge from cluster (nt, j) to CRF node (slot, i).
   * Returns true if newly added.
   */
  addFailEdge(nt: number, j: number, slot: number, i: number): boolean {
    const cKey = this.clusterKey(nt, j);
    const eKey = this.edgeKey(cKey, slot, i, "f");
    if (this.failEdgeSet.has(eKey)) return false;
    this.failEdgeSet.add(eKey);
    const cluster = this.clusters.get(cKey)!;
    cluster.failEdges.push({ slot, pos: i });
    return true;
  }

  /** Get all match-edge targets for cluster (nt, j) */
  getMatchEdges(nt: number, j: number): CRFEdgeTarget[] {
    const cluster = this.clusters.get(this.clusterKey(nt, j));
    return cluster ? cluster.matchEdges : [];
  }

  /** Get all fail-edge targets for cluster (nt, j) */
  getFailEdges(nt: number, j: number): CRFEdgeTarget[] {
    const cluster = this.clusters.get(this.clusterKey(nt, j));
    return cluster ? cluster.failEdges : [];
  }
}
