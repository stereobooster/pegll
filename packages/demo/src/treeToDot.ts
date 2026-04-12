import type { ParseTreeChild } from "pegll";

function escape(s: string): string {
  return s.replace(/([|{}\\"<>])/g, "\\$1");
}

function isSynthetic(rule: string): boolean {
  return rule.startsWith("_rep0_") || rule.startsWith("_rep1_") || rule.startsWith("_opt_");
}

/** Flatten a node, skipping synthetic desugaring wrappers and collecting their leaf children */
function flattenChildren(children: ParseTreeChild[]): ParseTreeChild[] {
  const result: ParseTreeChild[] = [];
  for (const child of children) {
    if (child.type === "node" && isSynthetic(child.rule)) {
      result.push(...flattenChildren(child.children));
    } else {
      result.push(child);
    }
  }
  return result;
}

interface NodeInfo {
  id: string;
  label: string;
}

export interface TreeToDotOptions {
  simplify?: boolean;
  showPositions?: boolean;
}

export function treeToDot(tree: ParseTreeChild, options: TreeToDotOptions = {}): string {
  const { simplify = false, showPositions = false } = options;
  const nodes: NodeInfo[] = [];
  const edges: string[] = [];

  function posLabel(node: ParseTreeChild): string {
    return showPositions ? `|${node.start}..${node.end}` : "";
  }

  function walk(node: ParseTreeChild, prefix: string): string {
    const id = `${prefix}_${node.start}_${node.end}`;

    if (node.type === "token") {
      const label = `{${escape(node.terminal)}|${escape(node.value)}${posLabel(node)}}`;
      nodes.push({ id, label });
    } else {
      const label = `{${escape(node.rule)}${posLabel(node)}}`;
      nodes.push({ id, label });

      const children = simplify ? flattenChildren(node.children) : node.children;
      for (let i = 0; i < children.length; i++) {
        const childId = walk(children[i], `${prefix}c${i}`);
        edges.push(`  ${id} -> ${childId}`);
      }
    }

    return id;
  }

  walk(tree, "n");

  const lines = ["digraph AST {", '  node [fontname="system-ui"]'];

  for (const { id, label } of nodes) {
    lines.push(`  ${id} [label="${label}" shape=record style=rounded height=0.3]`);
  }

  for (const edge of edges) {
    lines.push(edge);
  }

  lines.push("}");
  return lines.join("\n");
}
