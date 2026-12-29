// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import {
	type App,
	PluginSettingTab,
	type SettingDefinitionItem,
	type SettingDefinitionPage,
	type SettingGroupItem,
} from "obsidian";
import type OxiGuitarPlugin from "./main";
import { DEFAULT_SETTINGS, type FieldKey, FIELDS, FONT_ROLES, type Settings } from "./settings";

/** The font list's entry for a font it doesn't list. */
const OTHER_FONT = "other";

/** The colour a field starts from when it is given one of its own. */
const FIRST_COLOUR = "#4488ff";

/** The parts of a field's style that settings show under another shape. */
type FieldControl = "listedFont" | "ownColour";

export class OxiGuitarSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: OxiGuitarPlugin,
	) {
		super(app, plugin);
	}

	override getSettingDefinitions(): SettingDefinitionItem[] {
		const onPaper = () => ["page", "parchment"].includes(this.plugin.settings.layout);
		return [
			{
				type: "group",
				heading: "Music",
				items: [
					{
						name: "Tracks",
						desc: "All the tracks of a long song take about twice as long to open.",
						control: {
							type: "dropdown",
							key: "tracks",
							options: {
								"first-tab": "First with tablature",
								"all-tab": "All with tablature",
								all: "All",
							},
						},
					},
					{
						name: "Notation",
						desc: "Tracks without tablature, such as vocals, always show standard notation.",
						control: {
							type: "dropdown",
							key: "notation",
							options: {
								tab: "Tablature",
								both: "Tablature and standard",
								standard: "Standard",
							},
						},
					},
					{
						name: "Size",
						control: {
							type: "slider",
							key: "zoom",
							min: 0.5,
							max: 2.5,
							step: 0.05,
							displayFormat: (zoom) => `${Math.round(zoom * 100)}%`,
						},
					},
					{ name: "Dynamics", control: { type: "toggle", key: "dynamics" } },
					{
						name: "Tell hammer-ons and pull-offs apart",
						desc: "Marks each with H or P.",
						control: { type: "toggle", key: "hammerPullLetters" },
					},
				],
			},
			{
				type: "group",
				heading: "Layout",
				items: [
					{
						name: "Layout",
						control: {
							type: "dropdown",
							key: "layout",
							options: {
								vertical: "Vertical: fills the note",
								horizontal: "Horizontal: one long line",
								page: "Page",
								parchment: "Parchment: one long page",
							},
						},
					},
					{
						name: "Paper",
						visible: onPaper,
						control: {
							type: "dropdown",
							key: "paper",
							options: { a4: "A4", letter: "Letter" },
						},
					},
					{
						name: "Bar numbers",
						control: {
							type: "dropdown",
							key: "barNumbers",
							options: { all: "Every bar", "first-of-row": "First of each line", none: "None" },
						},
					},
					{
						name: "4/4 and 2/2 as symbols on the staff",
						control: { type: "toggle", key: "timeSymbolsStaff" },
					},
					{
						name: "4/4 and 2/2 as symbols on the tablature",
						control: { type: "toggle", key: "timeSymbolsTab" },
					},
					{
						name: "Colours",
						control: {
							type: "dropdown",
							key: "colours",
							options: { obsidian: "Follow Obsidian", light: "Light page", dark: "Dark page" },
						},
					},
				],
			},
			{
				type: "group",
				heading: "Text",
				items: [
					{
						name: "Header",
						desc: "The fields below, the tuning and the chord diagrams, above the music.",
						control: { type: "toggle", key: "header" },
					},
					...(Object.keys(FIELDS) as FieldKey[]).map((key) => this.fieldPage(key)),
				],
			},
		];
	}

	override getControlValue(key: string): unknown {
		const [group, field, part] = key.split(".");
		if (group !== "fields") return this.plugin.settings[key as keyof Settings];
		const style = this.plugin.settings.fields[field as FieldKey];
		switch (part as FieldControl | keyof typeof style) {
			case "listedFont":
				return style.font in this.fonts() ? style.font : OTHER_FONT;
			case "ownColour":
				return style.colour !== null;
			default:
				return style[part as keyof typeof style];
		}
	}

	override async setControlValue(key: string, value: unknown): Promise<void> {
		const { settings } = this.plugin;
		const [group, field, part] = key.split(".");
		let changed: Settings = { ...settings, [key]: value };
		if (group === "fields") {
			const style = { ...settings.fields[field as FieldKey] };
			switch (part as FieldControl | keyof typeof style) {
				case "listedFont":
					style.font = value === OTHER_FONT ? "" : (value as string);
					break;
				case "ownColour":
					style.colour = value ? FIRST_COLOUR : null;
					break;
				default:
					Object.assign(style, { [part as string]: value });
			}
			changed = { ...settings, fields: { ...settings.fields, [field as FieldKey]: style } };
		}
		const saved = this.plugin.change(changed);
		// Rows that depend on this one show or hide. Not after typing or
		// sliding, which `update` would interrupt.
		if (["layout", "shown", "listedFont", "ownColour"].includes(part ?? key)) this.update();
		await saved;
	}

	private fieldPage(key: FieldKey): SettingDefinitionPage {
		const style = () => this.plugin.settings.fields[key];
		const toggle = (name: string, part: string): SettingGroupItem => ({
			name,
			control: { type: "toggle", key: `fields.${key}.${part}` },
		});
		return {
			type: "page",
			name: FIELDS[key],
			displayValue: () => (style().shown ? "Shown" : "Hidden"),
			items: [
				toggle("Show", "shown"),
				{
					name: "Font",
					desc: "Fonts Obsidian has loaded. Another font works on the devices that have it.",
					control: {
						type: "dropdown",
						key: `fields.${key}.listedFont`,
						options: { ...this.fonts(), [OTHER_FONT]: "Another font" },
					},
				},
				{
					name: "Font name",
					visible: () => !(style().font in this.fonts()),
					control: { type: "text", key: `fields.${key}.font` },
				},
				{
					name: "Size",
					control: {
						type: "number",
						key: `fields.${key}.size`,
						min: 4,
						max: 96,
						step: "any",
						defaultValue: DEFAULT_SETTINGS.fields[key].size,
						validate: (size) => (size >= 4 && size <= 96 ? undefined : "From 4 to 96 points."),
					},
				},
				toggle("Bold", "bold"),
				toggle("Italic", "italic"),
				toggle("Underline", "underline"),
				{
					name: "Alignment",
					control: {
						type: "dropdown",
						key: `fields.${key}.align`,
						options: { left: "Left", centre: "Centre", right: "Right" },
					},
				},
				toggle("Colour of its own", "ownColour"),
				{
					name: "Colour",
					visible: () => style().colour !== null,
					control: { type: "color", key: `fields.${key}.colour` },
				},
			],
		};
	}

	/**
	 * Every font the settings can list: Obsidian's own choices, and the
	 * families it, its theme and its snippets have loaded. No system tells a
	 * web page which fonts are installed, so those can only be named. The
	 * notes' window is asked: the settings may be in one of their own, which
	 * loads a font only once it uses it.
	 */
	private fonts(): Record<string, string> {
		const { fonts } = this.app.workspace.containerEl.ownerDocument;
		const loaded = [...fonts].map((face) => face.family.replace(/^["']|["']$/g, ""));
		const families = [...new Set(loaded)].sort((a, b) => a.localeCompare(b));
		return { ...FONT_ROLES, ...Object.fromEntries(families.map((family) => [family, family])) };
	}
}
