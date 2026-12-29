// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import { normalizePath } from "obsidian";

/**
 * The vault path of `written`, which is relative to the folder `note` is
 * in; null when it leads out of the vault.
 */
export function resolvePath(note: string, written: string): string | null {
	const path = note.split("/").slice(0, -1);
	for (const part of written.split("/")) {
		if (part === "..") {
			if (path.pop() === undefined) return null;
		} else if (part !== "" && part !== ".") {
			path.push(part);
		}
	}
	return normalizePath(path.join("/"));
}

/**
 * Whether a code block's one line names an ABC file. A tune can end in ".abc"
 * too, three short notes, but one that long has bars or fields, and Obsidian
 * allows neither "|" nor ":" in a file's name.
 */
export function isAbcPath(written: string): boolean {
	return /^[^\n|:]*[^\s|:]\.abc$/i.test(written.trim());
}
