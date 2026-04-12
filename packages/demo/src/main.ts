import "./style.css";
import "@beoe/pan-zoom/css/PanZoomUi.css";
import { PanZoomUi } from "@beoe/pan-zoom";
import { parseGrammar, parse, extractTree } from "pegll";
import { treeToDot } from "./treeToDot.js";
import { renderDot } from "./renderDot.js";
import { downloadSvg } from "./downloadSvg.js";

const grammarEl = document.getElementById("grammar") as HTMLTextAreaElement;
const inputEl = document.getElementById("input") as HTMLTextAreaElement;
const parseBtnEl = document.getElementById("parse-btn") as HTMLButtonElement;
const downloadBtnEl = document.getElementById("download-btn") as HTMLButtonElement;
const simplifyEl = document.getElementById("simplify") as HTMLInputElement;
const positionsEl = document.getElementById("positions") as HTMLInputElement;
const errorEl = document.getElementById("error") as HTMLDivElement;
const graphEl = document.getElementById("graph") as HTMLElement;

// Read URL state on load
const params = new URL(window.location.href).searchParams;
if (params.has("g")) grammarEl.value = params.get("g")!;
if (params.has("t")) inputEl.value = params.get("t")!;

import type { ParseTreeChild } from "pegll";

let panZoomInstance: PanZoomUi | null = null;
let lastSvgMarkup = "";
let lastTree: ParseTreeChild | null = null;

function updateUrl() {
  const u = new URL(window.location.href);
  u.searchParams.set("g", grammarEl.value);
  u.searchParams.set("t", inputEl.value);
  window.history.replaceState({}, "", u);
}

function showError(msg: string) {
  errorEl.hidden = false;
  errorEl.textContent = msg;
  if (panZoomInstance) {
    panZoomInstance.off();
    panZoomInstance = null;
  }
  graphEl.innerHTML = "";
  lastSvgMarkup = "";
  lastTree = null;
  downloadBtnEl.disabled = true;
}

function renderTree(tree: ParseTreeChild) {
  const dot = treeToDot(tree, {
    simplify: simplifyEl.checked,
    showPositions: positionsEl.checked,
  });
  const svgMarkup = renderDot(dot);
  lastSvgMarkup = svgMarkup;

  if (panZoomInstance) {
    panZoomInstance.off();
    panZoomInstance = null;
  }

  graphEl.innerHTML = svgMarkup;
  const svgElement = graphEl.querySelector("svg") as SVGSVGElement;

  if (svgElement) {
    svgElement.removeAttribute("width");
    svgElement.removeAttribute("height");
    panZoomInstance = new PanZoomUi({
      element: svgElement,
      container: graphEl,
    });
    panZoomInstance.on();
  }

  downloadBtnEl.disabled = false;
}

function runParse() {
  updateUrl();
  errorEl.hidden = true;
  errorEl.textContent = "";

  try {
    const grammar = parseGrammar(grammarEl.value.trim());
    const inputText = inputEl.value;
    const result = parse(grammar, inputText);

    if (!result.success) {
      showError(`Parse failed at position ${result.rightExtent}`);
      return;
    }

    const tree = extractTree(result.bsr, result.grammar, result.slotTable, inputText);

    if (!tree) {
      showError("No parse tree produced.");
      return;
    }

    if (tree.end < inputText.length) {
      showError(
        `Parsing stopped at position ${tree.end} of ${inputText.length}. Remaining input: "${inputText.slice(tree.end)}"`,
      );
      return;
    }

    lastTree = tree;
    renderTree(tree);
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

parseBtnEl.addEventListener("click", runParse);

simplifyEl.addEventListener("change", () => {
  if (lastTree) renderTree(lastTree);
});

positionsEl.addEventListener("change", () => {
  if (lastTree) renderTree(lastTree);
});

downloadBtnEl.addEventListener("click", () => {
  if (lastSvgMarkup) downloadSvg(lastSvgMarkup);
});

// Auto-parse if URL had params
if (params.has("g") || params.has("t")) {
  runParse();
}
