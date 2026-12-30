// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// What the window and the worker say to each other, and what the renderer
// answers (the Rust types `Tab`, `Sheet`, `Strip`, `Layer` and `Text`).

/** What a song is written in: "gp" is a Guitar Pro 7 or 8 file. */
export type Language = "gp" | "musicxml" | "alphatex" | "abc";

/** A song as it is written: a file's bytes, or text in the note. */
export interface Written {
	language: Language;
	data: ArrayBuffer | string;
}

/** To the worker. Every request is answered, in order. */
export type Request =
	| { id: number; kind: "open"; song: number; written: Written }
	| { id: number; kind: "engrave"; song: number; settings: string; width: number }
	| { id: number; kind: "close"; song: number };

/** From the worker: `result` is a `Tab` as JSON for "engrave", else empty. */
export type Response = { id: number; result: string } | { id: number; error: string };

export interface Tab {
	label: string;
	sheets: Sheet[];
}

/** Sizes in CSS pixels. */
export interface Sheet {
	width: number;
	height: number;
	strips: Strip[];
}

export interface Strip {
	width: number;
	height: number;
	viewBox: [number, number, number, number];
	layers: Layer[];
	texts: Text[];
}

/** `paint` is a role ("ink", "page", ...) or a "#rrggbbaa" colour. */
export interface Layer {
	paint: string;
	stroke: number | null;
	data: string;
}

export interface Text {
	field: string;
	text: string;
	paint: string;
	size: number;
	x: number;
	y: number;
	anchor: string;
}
