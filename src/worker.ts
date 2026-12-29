// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// The worker: the renderer, off the window's thread, so that opening a long
// song never holds up scrolling or typing.

import module from "../pkg/renderer.wasm.gz";
import init, { Engraver, Song } from "../pkg/renderer.js";
import type { Request, Response as Answer, Written } from "./messages";

async function start(): Promise<Engraver> {
	// Compiled while it is decompressed. The type lets the browser do so.
	const bytes = new Blob([module]).stream().pipeThrough(new DecompressionStream("gzip"));
	await init({
		module_or_path: new Response(bytes, { headers: { "Content-Type": "application/wasm" } }),
	});
	return new Engraver();
}

const engraver = start();
const songs = new Map<number, Song>();

function read(data: Written): Song {
	return typeof data === "string" ? Song.readAlphatex(data) : Song.read(new Uint8Array(data));
}

function answer(engraver: Engraver, request: Request): string {
	const song = songs.get(request.song);
	switch (request.kind) {
		case "open":
			songs.set(request.song, read(request.data));
			return "";
		case "engrave":
			if (!song) throw new Error("The song is closed.");
			return engraver.engrave(song, request.settings, request.width);
		case "close":
			song?.free();
			songs.delete(request.song);
			return "";
	}
}

async function reply(request: Request): Promise<Answer> {
	try {
		return { id: request.id, result: answer(await engraver, request) };
	} catch (error) {
		// The renderer's own errors are sentences, not Error objects.
		return { id: request.id, error: error instanceof Error ? error.message : String(error) };
	}
}

self.addEventListener("message", (event: MessageEvent<Request>) => {
	void reply(event.data).then((message) => self.postMessage(message));
});
