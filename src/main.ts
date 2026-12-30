// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import { type MarkdownPostProcessorContext, Plugin } from "obsidian";
import { pasteAbc } from "./paste";
import { isAbcPath, resolvePath } from "./paths";
import { Renderer } from "./renderer";
import { DEFAULT_SETTINGS, merge, type Settings } from "./settings";
import { OxiGuitarSettingTab } from "./settings-tab";
import { type Source, TabView } from "./view";

type Handler = (
	source: string,
	el: HTMLElement,
	context: MarkdownPostProcessorContext,
) => Promise<void>;

export default class OxiGuitarPlugin extends Plugin {
	override settings: Settings = DEFAULT_SETTINGS;
	readonly renderer = new Renderer();
	private readonly views = new Set<TabView>();

	override async onload(): Promise<void> {
		this.settings = merge(DEFAULT_SETTINGS, await this.loadData());
		this.registerMarkdownCodeBlockProcessor("oxiguitar", (source, el, context) =>
			this.showFile(source, el, context),
		);
		this.addLanguage("musicxml", (source, el, context) => this.showMusicxml(source, el, context));
		this.addLanguage("alphatex", (source, el, context) => this.showAlphatex(source, el, context));
		this.addLanguage("abc", (source, el, context) => this.showAbc(source, el, context));
		this.registerEvent(this.app.workspace.on("editor-paste", pasteAbc));
		this.addSettingTab(new OxiGuitarSettingTab(this.app, this));
		this.register(() => this.renderer.stop());
	}

	/** Keeps `settings` and draws the open tabs with them. */
	async change(settings: Settings): Promise<void> {
		this.settings = settings;
		for (const view of this.views) void view.refresh();
		await this.saveData(settings);
	}

	/**
	 * Obsidian lets one plugin have a language. Where another one draws this
	 * one already, its blocks are its own and all others still ours.
	 */
	private addLanguage(language: string, handler: Handler): void {
		try {
			this.registerMarkdownCodeBlockProcessor(language, handler);
		} catch {
			// Another plugin has it.
		}
	}

	private async showFile(...[source, el, context]: Parameters<Handler>): Promise<void> {
		const path = onePath(source, context);
		if (path === null) {
			say(el, "Write the path of one .gp or .abc file here, relative to this note.");
			return;
		}
		await this.show({ language: isAbcPath(path) ? "abc" : "gp", path }, el, context);
	}

	private async showMusicxml(...[source, el, context]: Parameters<Handler>): Promise<void> {
		const language = "musicxml";
		const text = source.trim();
		// XML starts with this, and no path does.
		if (text.startsWith("<")) {
			await this.show({ language, text }, el, context);
			return;
		}
		const path = onePath(source, context);
		if (path === null) {
			say(
				el,
				"Paste MusicXML here, or write the path of one .musicxml or .mxl file, relative to this note.",
			);
			return;
		}
		await this.show({ language, path }, el, context);
	}

	private async showAlphatex(...[source, el, context]: Parameters<Handler>): Promise<void> {
		if (source.trim() === "") {
			say(el, "Write alphaTex here, such as 3.3 5.3 7.3 5.3");
			return;
		}
		await this.show({ language: "alphatex", text: source }, el, context);
	}

	private async showAbc(...[source, el, context]: Parameters<Handler>): Promise<void> {
		if (source.trim() === "") {
			say(el, "Write ABC here, such as GABc dedB, or the path of an .abc file, relative to this note.");
			return;
		}
		if (isAbcPath(source)) await this.showFile(source, el, context);
		else await this.show({ language: "abc", text: source }, el, context);
	}

	/**
	 * Obsidian waits for the promise before it prints a note or exports it
	 * to PDF, so the first drawing is in it.
	 */
	private async show(
		source: Source,
		el: HTMLElement,
		context: MarkdownPostProcessorContext,
	): Promise<void> {
		const view = new TabView(el.createDiv(), this, source);
		this.views.add(view);
		view.register(() => this.views.delete(view));
		context.addChild(view);
		await view.refresh();
	}
}

/** The file a block names, or null if it doesn't name one in the vault. */
function onePath(source: string, context: MarkdownPostProcessorContext): string | null {
	const written = source.trim();
	if (written === "" || written.includes("\n")) return null;
	return resolvePath(context.sourcePath, written);
}

function say(el: HTMLElement, text: string): void {
	el.createDiv({ cls: "oxiguitar-message", text });
}
