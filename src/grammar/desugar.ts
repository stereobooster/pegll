import type { Expr, Rule } from "./types.js";

/**
 * Desugar syntactic sugar operators (?, *, +) into fresh nonterminals
 * with ordered choice, per paper Figure 10:
 *   α?  → fresh NT Rα? := α / ε
 *   α*  → fresh NT Rα* := α Rα* / ε
 *   α+  → fresh NT Rα+ := α Rα*
 */
export function desugar(rules: Rule[]): Rule[] {
  const freshRules: Rule[] = [];
  let freshCounter = 0;

  function freshName(suffix: string): string {
    return `_${suffix}_${freshCounter++}`;
  }

  function desugarExpr(expr: Expr): Expr {
    switch (expr.type) {
      case "nt":
      case "literal":
      case "charClass":
      case "any":
      case "empty":
        return expr;

      case "seq":
        return { type: "seq", exprs: expr.exprs.map(desugarExpr) };

      case "orderedChoice":
        return { type: "orderedChoice", alts: expr.alts.map(desugarExpr) };

      case "unorderedChoice":
        return { type: "unorderedChoice", alts: expr.alts.map(desugarExpr) };

      case "posLookahead":
        return { type: "posLookahead", expr: desugarExpr(expr.expr) };

      case "negLookahead":
        return { type: "negLookahead", expr: desugarExpr(expr.expr) };

      case "optional": {
        // α? → fresh NT := α / ε
        const inner = desugarExpr(expr.expr);
        const name = freshName("opt");
        freshRules.push({
          name,
          expr: { type: "orderedChoice", alts: [inner, { type: "empty" }] },
        });
        return { type: "nt", name };
      }

      case "zeroOrMore": {
        // α* → fresh NT Rα* := α Rα* / ε
        const inner = desugarExpr(expr.expr);
        const repName = freshName("rep0");
        freshRules.push({
          name: repName,
          expr: {
            type: "orderedChoice",
            alts: [
              { type: "seq", exprs: [inner, { type: "nt", name: repName }] },
              { type: "empty" },
            ],
          },
        });
        return { type: "nt", name: repName };
      }

      case "oneOrMore": {
        // α+ → fresh NT Rα+ := α Rα*
        // where Rα* := α Rα* / ε
        const inner = desugarExpr(expr.expr);
        const rep0Name = freshName("rep0");
        freshRules.push({
          name: rep0Name,
          expr: {
            type: "orderedChoice",
            alts: [
              { type: "seq", exprs: [inner, { type: "nt", name: rep0Name }] },
              { type: "empty" },
            ],
          },
        });
        const rep1Name = freshName("rep1");
        freshRules.push({
          name: rep1Name,
          expr: { type: "seq", exprs: [inner, { type: "nt", name: rep0Name }] },
        });
        return { type: "nt", name: rep1Name };
      }
    }
  }

  const desugaredRules = rules.map((r) => ({
    name: r.name,
    expr: desugarExpr(r.expr),
  }));

  return [...desugaredRules, ...freshRules];
}
