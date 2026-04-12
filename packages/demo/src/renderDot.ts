import { Graphviz } from "@hpcc-js/wasm-graphviz";
import { optimize, type Config as SvgoConfig } from "svgo";

const graphviz = await Graphviz.load();

const svgoConfig: SvgoConfig = {
  plugins: [
    {
      name: "preset-default",
      params: {
        overrides: {
          removeViewBox: false,
        },
      },
    },
  ],
};

export function renderDot(dot: string): string {
  const svg = graphviz.dot(dot);
  return optimize(svg, svgoConfig).data;
}
