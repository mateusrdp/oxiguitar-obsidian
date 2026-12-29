// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import type { Editor, EditorPosition } from "obsidian";

/** How OxiGuitar's "Copy as ABC" signs a text (its `CREATOR`). */
const COPIED = /^I:abc-creator OxiGuitar ABC /m;

/** What stands before a line's own text in a quote, a callout or a list. */
const BEFORE_TEXT = /^([\s>]*)([-*+]\s+|\d+[.)]\s+)?/;

/**
 * Puts bars or beats copied from OxiGuitar into an `abc` code block, so that
 * pasting them is all it takes. Any other text is pasted as always, and so is
 * a copy that goes into a code block already there.
 */
export function pasteAbc(event: ClipboardEvent, editor: Editor): void {
	const text = event.clipboardData?.getData("text/plain") ?? "";
	const from = editor.getCursor("from");
	if (event.defaultPrevented || !COPIED.test(text) || isInCodeBlock(editor, from)) return;
	event.preventDefault();

	const before = editor.getLine(from.line).slice(0, from.ch);
	const [prefix = "", quote = "", bullet = ""] = BEFORE_TEXT.exec(before) ?? [];
	// Under a list item's text, as deep as it: the block is then part of it.
	const newLine = `\n${quote}${" ".repeat(bullet.length)}`;
	const block = ["```abc", ...text.trimEnd().split(/\r?\n/), "```", ""].join(newLine);
	editor.replaceSelection(before === prefix ? block : newLine + block);
}

/** Whether a line is between the fences of a code block. */
function isInCodeBlock(editor: Editor, at: EditorPosition): boolean {
	let open: string | null = null;
	for (let i = 0; i < at.line; i++) {
		const text = editor.getLine(i).replace(BEFORE_TEXT, "");
		// Backticks that close on the same line are code within it.
		const fence = /^(?:`{3,}(?!.*`)|~{3,})/.exec(text)?.[0];
		if (!fence) continue;
		if (open === null) open = fence;
		// Closed by as many of the same sign, or more, alone on their line.
		else if (fence.startsWith(open) && text.trim() === fence) open = null;
	}
	return open !== null;
}
