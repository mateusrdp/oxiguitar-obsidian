// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// Builds the renderer: Rust to WebAssembly, its JavaScript side, optimised
// and compressed, into target/renderer/. esbuild.config.mjs takes it there.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const TARGET = "wasm32-unknown-unknown";
const OUT = "target/renderer";

// WebAssembly every engine Obsidian runs in has had for years (iPadOS 16.4
// and later). wasm-opt's --all-features emits proposals tablets don't know.
const FEATURES = [
  "bulk-memory",
  "multivalue",
  "mutable-globals",
  "nontrapping-float-to-int",
  "reference-types",
  "sign-ext",
];

// Rust writes the paths of its sources into the module. Without this machine's
// part of them, the same source gives the same main.js anywhere: Obsidian
// compares a release with a build of its own.
const cargoHome = process.env.CARGO_HOME ?? join(homedir(), ".cargo");
const flags = [`--remap-path-prefix=${cargoHome}=/cargo`, `--remap-path-prefix=${process.cwd()}=/src`];
const env = { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join("\x1f") };

const run = (program, args) => execFileSync(program, args, { stdio: "inherit", env });

// Extra options for cargo, such as --ignore-rust-version.
const extra = process.argv.slice(2);
const cargo = (command, ...args) => run("cargo", [command, "--locked", ...extra, ...args]);

mkdirSync(OUT, { recursive: true });
cargo("build", "--release", "--lib", "--target", TARGET, "-p", "oxiguitar-obsidian-renderer");
cargo(
  "run", "--quiet", "-p", "oxiguitar-obsidian-bindgen", "--",
  `target/${TARGET}/release/oxiguitar_obsidian_renderer.wasm`, OUT,
);
run(process.execPath, [
  createRequire(import.meta.url).resolve("binaryen/bin/wasm-opt"),
  "-O3",
  "--strip-debug",
  ...FEATURES.map((feature) => `--enable-${feature}`),
  `${OUT}/renderer_bg.wasm`,
  "-o",
  `${OUT}/renderer.wasm`,
]);
const packed = gzipSync(readFileSync(`${OUT}/renderer.wasm`), { level: 9 });
writeFileSync(`${OUT}/renderer.wasm.gz`, packed);
console.log(`${OUT}/renderer.wasm.gz: ${Math.round(packed.length / 1024)} KB`);
