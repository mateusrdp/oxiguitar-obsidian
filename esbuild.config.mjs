// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// Bundles the plugin into main.js, the one program file Obsidian installs:
// the worker, with the renderer's module inside, is a string in it.

import { build } from "esbuild";

const common = {
  bundle: true,
  minify: true,
  target: "es2022",
  legalComments: "none",
  logLevel: "warning",
};

/** `import program from "worker:FILE"`: the file, bundled on its own, as text. */
const worker = {
  name: "worker",
  setup({ onResolve, onLoad, resolve }) {
    onResolve({ filter: /^worker:/ }, async ({ path, ...from }) => {
      const found = await resolve(path.slice("worker:".length), from);
      return { ...found, namespace: "worker" };
    });
    onLoad({ filter: /.*/, namespace: "worker" }, async ({ path }) => {
      const { outputFiles } = await build({
        ...common,
        entryPoints: [path],
        format: "iife",
        loader: { ".gz": "binary" },
        write: false,
      });
      return { contents: outputFiles[0].text, loader: "text" };
    });
  },
};

await build({
  ...common,
  entryPoints: ["src/main.ts"],
  outfile: "main.js",
  format: "cjs",
  external: ["obsidian"],
  banner: { js: "/* OxiGuitar for Obsidian. Source: https://github.com/mateusrdp/oxiguitar-obsidian */" },
  plugins: [worker],
});
