// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// What esbuild.config.mjs puts in place of these imports.

/** The renderer's WebAssembly module, compressed. */
declare module "*.wasm.gz" {
	const bytes: Uint8Array<ArrayBuffer>;
	export default bytes;
}

/** The worker's whole program as text. */
declare module "worker:*" {
	const program: string;
	export default program;
}

/** Every window has a constructor of its own, which the DOM's types leave out. */
interface Window {
	ResizeObserver: typeof ResizeObserver;
}
