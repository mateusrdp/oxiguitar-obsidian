// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// What the settings tab holds. Everything under `EngraverSettings` goes to
// the renderer as it is (`Settings` in crates/renderer/src/options.rs).

export type Align = "left" | "centre" | "right";

export interface EngraverField {
	shown: boolean;
	/** In points. */
	size: number;
	align: Align;
	/** "#rrggbb", or null for the field's usual colour. */
	colour: string | null;
}

export interface EngraverSettings {
	layout: "vertical" | "horizontal" | "page" | "parchment";
	paper: "a4" | "letter";
	zoom: number;
	tracks: "first-tab" | "all-tab" | "all";
	notation: "tab" | "both" | "standard";
	header: boolean;
	dynamics: boolean;
	barNumbers: "all" | "first-of-row" | "none";
	timeSymbolsStaff: boolean;
	timeSymbolsTab: boolean;
	hammerPullLetters: boolean;
	fields: Record<string, EngraverField>;
}

/** The part of a field's style the browser draws. */
export interface FieldFont {
	/** A CSS font family: one of `FONT_ROLES`, or a font's name. */
	font: string;
	bold: boolean;
	italic: boolean;
	underline: boolean;
}

export interface Settings extends EngraverSettings {
	colours: "obsidian" | "light" | "dark";
	fields: Record<FieldKey, EngraverField & FieldFont>;
}

/** The fonts picked in Obsidian's Appearance settings. */
export const FONT_ROLES = {
	"var(--font-text)": "Obsidian's text font",
	"var(--font-interface)": "Obsidian's interface font",
	"var(--font-monospace)": "Obsidian's monospace font",
} as const;

/** The score's text, by the engraver's names for it, in the header's order. */
export const FIELDS = {
	title: "Title",
	subtitle: "Subtitle",
	artist: "Artist",
	album: "Album",
	music: "Music by",
	words: "Words by",
	transcriber: "Transcribed by",
	notices: "Notices",
	instructions: "Instructions",
	sections: "Section names",
	copyright: "Copyright",
} as const;

export type FieldKey = keyof typeof FIELDS;

function field(size: number, align: Align, shown = true): EngraverField & FieldFont {
	return {
		shown,
		size,
		align,
		colour: null,
		font: "var(--font-text)",
		bold: false,
		italic: false,
		underline: false,
	};
}

/** OxiGuitar's own defaults, and the layout that follows the note's width. */
export const DEFAULT_SETTINGS: Settings = {
	layout: "vertical",
	paper: "a4",
	zoom: 1,
	tracks: "first-tab",
	notation: "tab",
	header: true,
	dynamics: false,
	barNumbers: "first-of-row",
	timeSymbolsStaff: false,
	timeSymbolsTab: false,
	hammerPullLetters: false,
	colours: "obsidian",
	fields: {
		title: field(22, "centre"),
		subtitle: field(14, "centre"),
		artist: field(13, "centre"),
		album: field(11, "centre"),
		music: field(10, "right"),
		words: field(10, "right"),
		transcriber: field(10, "right"),
		notices: field(10, "left", false),
		instructions: field(10, "left", false),
		sections: field(9.9, "left"),
		copyright: field(8, "centre"),
	},
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `defaults` with what `saved` holds of it. Only a value of the default's
 * type is taken, so a file from another version, or edited by hand, never
 * breaks a tab. A field's colour is the one value that may be null.
 */
export function merge<T>(defaults: T, saved: unknown): T {
	if (isRecord(defaults)) {
		const from = isRecord(saved) ? saved : {};
		return Object.fromEntries(
			Object.entries(defaults).map(([key, value]) => [key, merge(value, from[key])]),
		) as T;
	}
	const fits = defaults === null ? typeof saved === "string" : typeof saved === typeof defaults;
	return fits ? (saved as T) : defaults;
}

/** What the renderer needs to know. */
export function engraverSettings(settings: Settings): EngraverSettings {
	const { colours: _colours, fields, ...engraver } = settings;
	return {
		...engraver,
		fields: Object.fromEntries(
			Object.entries(fields).map(([key, { shown, size, align, colour }]) => [
				key,
				{ shown, size, align, colour },
			]),
		),
	};
}
