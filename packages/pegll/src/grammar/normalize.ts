import type {
  Expr,
  Rule,
  Grammar,
  Atom,
  NormalizedAlternate,
  NormalizedRule,
  TerminalDef,
  NormalizedGrammar,
} from "./types.js";
import { desugar } from "./desugar.js";

/**
 * Normalize a user-facing Grammar into a NormalizedGrammar:
 * 1. Desugar ?, *, + into fresh nonterminals
 * 2. Collect all terminals (literals, charClasses, any)
 * 3. Flatten nested sequences/choices into flat alternates of atoms
 * 4. Map names to indices
 */
export function normalize(grammar: Grammar): NormalizedGrammar {
  const desugaredRules = desugar(grammar.rules);

  // Collect terminals and nonterminals
  const terminalMap = new Map<string, number>(); // key → index
  const terminals: TerminalDef[] = [];
  const ntMap = new Map<string, number>();
  const freshRules: Rule[] = [];
  let freshCounter = 0;

  function freshName(prefix: string): string {
    return `_sub_${prefix}_${freshCounter++}`;
  }

  // Register all rule names as nonterminals first
  for (const rule of desugaredRules) {
    if (!ntMap.has(rule.name)) {
      ntMap.set(rule.name, ntMap.size);
    }
  }

  function getTerminalIndex(expr: Expr): number {
    let key: string;
    let pattern: RegExp;
    let isLiteral = false;

    switch (expr.type) {
      case "literal":
        key = `lit:${expr.value}`;
        pattern = new RegExp(escapeRegex(expr.value), "y");
        isLiteral = true;
        break;
      case "charClass": {
        const neg = expr.negated ? "^" : "";
        key = `cc:${neg}${expr.chars}`;
        pattern = new RegExp(`[${neg}${expr.chars}]`, "y");
        break;
      }
      case "any":
        key = "any";
        pattern = new RegExp(".", "sy");
        break;
      default:
        throw new Error(`Not a terminal: ${expr.type}`);
    }

    let idx = terminalMap.get(key);
    if (idx === undefined) {
      idx = terminals.length;
      terminalMap.set(key, idx);
      const name = isLiteral ? JSON.stringify((expr as { value: string }).value) : key;
      terminals.push({ name, pattern, isLiteral });
    }
    return idx;
  }

  function ensureNt(name: string): number {
    let idx = ntMap.get(name);
    if (idx === undefined) {
      idx = ntMap.size;
      ntMap.set(name, idx);
    }
    return idx;
  }

  // Flatten an Expr into a sequence of Atoms, generating fresh NTs for
  // nested structures (subexpressions that aren't simple atoms).
  function flattenToAtoms(expr: Expr): Atom[] {
    switch (expr.type) {
      case "nt":
        return [{ type: "nt", index: ensureNt(expr.name) }];

      case "literal":
      case "charClass":
      case "any":
        return [{ type: "terminal", index: getTerminalIndex(expr) }];

      case "empty":
        return []; // empty sequence

      case "seq":
        return expr.exprs.flatMap(flattenToAtoms);

      case "posLookahead": {
        // Lookahead target must be a nonterminal. Wrap if needed.
        const ntIdx = exprToNt(expr.expr);
        return [{ type: "posLookahead", ntIndex: ntIdx }];
      }

      case "negLookahead": {
        const ntIdx = exprToNt(expr.expr);
        return [{ type: "negLookahead", ntIndex: ntIdx }];
      }

      case "orderedChoice":
      case "unorderedChoice": {
        // Nested choice in a sequence position → extract as fresh NT
        const ntIdx = exprToNt(expr);
        return [{ type: "nt", index: ntIdx }];
      }

      default:
        throw new Error(`Unexpected expr type during normalization: ${(expr as Expr).type}`);
    }
  }

  // Ensure an expression is represented as a nonterminal (create fresh if needed)
  function exprToNt(expr: Expr): number {
    if (expr.type === "nt") {
      return ensureNt(expr.name);
    }
    const name = freshName("expr");
    freshRules.push({ name, expr });
    return ensureNt(name);
  }

  // Convert an Expr to alternates
  function exprToAlternates(expr: Expr): { ordered: boolean; alts: NormalizedAlternate[] } {
    if (expr.type === "orderedChoice") {
      return {
        ordered: true,
        alts: expr.alts.map((alt) => ({ symbols: flattenToAtoms(alt) })),
      };
    }
    if (expr.type === "unorderedChoice") {
      return {
        ordered: false,
        alts: expr.alts.map((alt) => ({ symbols: flattenToAtoms(alt) })),
      };
    }
    // Single alternate
    return {
      ordered: true,
      alts: [{ symbols: flattenToAtoms(expr) }],
    };
  }

  // Process all rules (original + fresh ones generated during flattening)
  const normalizedRules: NormalizedRule[] = [];
  const allRules = [...desugaredRules];

  for (let i = 0; i < allRules.length; i++) {
    const rule = allRules[i];
    ensureNt(rule.name);

    // Check for fresh rules generated during flattening
    const prevFreshCount = freshRules.length;
    const { ordered, alts } = exprToAlternates(rule.expr);
    // Add any fresh rules that were created
    for (let j = prevFreshCount; j < freshRules.length; j++) {
      allRules.push(freshRules[j]);
    }

    normalizedRules.push({
      name: rule.name,
      ordered,
      alternates: alts,
    });
  }

  // Build name arrays
  const ntNames: string[] = Array.from({ length: ntMap.size }, () => "");
  for (const [name, idx] of ntMap) {
    ntNames[idx] = name;
  }
  const terminalNames = terminals.map((t) => t.name);

  const startIdx = ntMap.get(grammar.start);
  if (startIdx === undefined) {
    throw new Error(`Start rule "${grammar.start}" not found`);
  }

  return {
    startRule: startIdx,
    rules: normalizedRules,
    terminals,
    ntNames,
    terminalNames,
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
