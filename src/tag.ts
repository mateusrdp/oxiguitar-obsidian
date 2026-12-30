// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import type { EngraverSettings } from "./settings";

type Notation = EngraverSettings["notation"];

/** What a tag may say. */
const NOTATIONS = new Map<string, Notation>([
	["tab", "tab"],
	["score", "standard"],
	["scores", "standard"],
	["both", "both"],
]);

/** What a code block holds. */
export interface Block {
	/** The music or the path, without the tag. */
	source: string;
	/** What its tag says to show, or null without one: what the settings say. */
	notation: Notation | null;
}

/**
 * Reads a block and its tag, `show: tab`, `show: score` or `show: both`; null
 * when the tag says anything else.
 *
 * The tag is a line in the block, its first or its last. Obsidian hands a
 * plugin what is between the fences alone, and in a printed note or an embed
 * has no way to ask what stands beside the language.
 */
export function readBlock(text: string): Block | null {
	const lines = text.split("\n");
	const written = (line: string) => line.trim() !== "";
	const ends = [lines.findIndex(written), lines.findLastIndex(written)];
	for (const at of ends) {
		const tag = /^\s*show:(.*)$/i.exec(lines[at] ?? "")?.[1];
		if (tag === undefined) continue;
		const notation = NOTATIONS.get(tag.trim().toLowerCase());
		if (!notation) return null;
		// Left empty rather than taken out: a mistake in alphaTex is named by
		// its line in the block.
		lines[at] = "";
		return { source: lines.join("\n"), notation };
	}
	return { source: text, notation: null };
}
