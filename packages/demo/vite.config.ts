import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: "es2022",
  },
  resolve: {
    alias: {
      svgo: "svgo/dist/svgo.browser.js",
    },
  },
  optimizeDeps: {
    exclude: ["@hpcc-js/wasm-graphviz"],
  },
});
