// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// Builds the renderer into pkg/: Rust to WebAssembly, optimised and
// compressed, with its JavaScript side and types.
//
// pkg/ is committed. Obsidian builds the plugin from a clean copy, to compare
// it with the release, on a machine without Rust; so does anyone who changes
// only the TypeScript. With --check nothing is written: it fails unless pkg/
// is, byte for byte, what crates/ builds. CI runs that on every change.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const TARGET = "wasm32-unknown-unknown";
const WORK = "target/renderer";
const PKG = "pkg";
const FILES = ["renderer.js", "renderer.d.ts", "renderer.wasm.gz"];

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

// The same bytes on every machine: the Rust of Cargo.toml (rustup reads the
// variable), and no paths of this machine in what Rust writes.
const [, rust] = /^rust-version = "(.+)"$/m.exec(readFileSync("Cargo.toml", "utf8"));
const cargoHome = process.env.CARGO_HOME ?? join(homedir(), ".cargo");
const flags = [`--remap-path-prefix=${cargoHome}=/cargo`, `--remap-path-prefix=${process.cwd()}=/src`];
const env = {
  ...process.env,
  RUSTUP_TOOLCHAIN: rust,
  CARGO_ENCODED_RUSTFLAGS: flags.join("\x1f"),
};

const run = (program, args) => execFileSync(program, args, { stdio: "inherit", env });
const cargo = (command, ...args) => run("cargo", [command, "--locked", ...args]);

mkdirSync(WORK, { recursive: true });
cargo("build", "--release", "--lib", "--target", TARGET, "-p", "oxiguitar-obsidian-renderer");
cargo(
  "run", "--quiet", "-p", "oxiguitar-obsidian-bindgen", "--",
  `target/${TARGET}/release/oxiguitar_obsidian_renderer.wasm`, WORK,
);
run(process.execPath, [
  createRequire(import.meta.url).resolve("binaryen/bin/wasm-opt"),
  "-O3",
  "--strip-debug",
  ...FEATURES.map((feature) => `--enable-${feature}`),
  `${WORK}/renderer_bg.wasm`,
  "-o",
  `${WORK}/renderer.wasm`,
]);
writeFileSync(
  `${WORK}/renderer.wasm.gz`,
  gzipSync(readFileSync(`${WORK}/renderer.wasm`), { level: 9 }),
);

const built = FILES.map((file) => [`${PKG}/${file}`, readFileSync(`${WORK}/${file}`)]);
if (process.argv.includes("--check")) {
  const old = built.filter(([file, bytes]) => !readFileSync(file).equals(bytes));
  for (const [file] of old) console.error(`${file} is not what crates/ builds`);
  if (old.length > 0) {
    console.error("Run `npm run build:wasm` and commit pkg/.");
    process.exit(1);
  }
  console.log("pkg/ is what crates/ builds");
} else {
  mkdirSync(PKG, { recursive: true });
  for (const [file, bytes] of built) writeFileSync(file, bytes);
}
