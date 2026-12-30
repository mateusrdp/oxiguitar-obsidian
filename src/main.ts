// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import { type MarkdownPostProcessorContext, Plugin } from "obsidian";
import { pasteAbc } from "./paste";
import { isAbcPath, resolvePath } from "./paths";
import { Renderer } from "./renderer";
import { DEFAULT_SETTINGS, merge, type Settings } from "./settings";
import { OxiGuitarSettingTab } from "./settings-tab";
import { type Block, readBlock } from "./tag";
import { type Source, TabView } from "./view";

type Handler = (
	block: Block,
	el: HTMLElement,
	context: MarkdownPostProcessorContext,
) => Promise<void>;

export default class OxiGuitarPlugin extends Plugin {
	override settings: Settings = DEFAULT_SETTINGS;
	readonly renderer = new Renderer();
	private readonly views = new Set<TabView>();

	override async onload(): Promise<void> {
		this.settings = merge(DEFAULT_SETTINGS, await this.loadData());
		this.addLanguage("oxiguitar", (...block) => this.showFile(...block));
		this.addLanguage("musicxml", (...block) => this.showMusicxml(...block));
		this.addLanguage("alphatex", (...block) => this.showAlphatex(...block));
		this.addLanguage("abc", (...block) => this.showAbc(...block));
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
			this.registerMarkdownCodeBlockProcessor(language, async (text, el, context) => {
				const block = readBlock(text);
				if (block) await handler(block, el, context);
				else say(el, "Write show: tab, show: score or show: both here.");
			});
		} catch {
			// Another plugin has it.
		}
	}

	private async showFile(...[block, el, context]: Parameters<Handler>): Promise<void> {
		const { notation } = block;
		const path = onePath(block.source, context);
		if (path === null) {
			say(el, "Write the path of one .gp or .abc file here, relative to this note.");
			return;
		}
		await this.show({ language: isAbcPath(path) ? "abc" : "gp", path, notation }, el, context);
	}

	private async showMusicxml(...[block, el, context]: Parameters<Handler>): Promise<void> {
		const language = "musicxml";
		const { notation } = block;
		const text = block.source.trim();
		// XML starts with this, and no path does.
		if (text.startsWith("<")) {
			await this.show({ language, text, notation }, el, context);
			return;
		}
		const path = onePath(block.source, context);
		if (path === null) {
			say(
				el,
				"Paste MusicXML here, or write the path of one .musicxml or .mxl file, relative to this note.",
			);
			return;
		}
		await this.show({ language, path, notation }, el, context);
	}

	private async showAlphatex(...[block, el, context]: Parameters<Handler>): Promise<void> {
		const { source: text, notation } = block;
		if (text.trim() === "") {
			say(el, "Write alphaTex here, such as 3.3 5.3 7.3 5.3");
			return;
		}
		await this.show({ language: "alphatex", text, notation }, el, context);
	}

	private async showAbc(...[block, el, context]: Parameters<Handler>): Promise<void> {
		const { source: text, notation } = block;
		if (text.trim() === "") {
			say(el, "Write ABC here, such as GABc dedB, or the path of an .abc file, relative to this note.");
			return;
		}
		if (isAbcPath(text)) await this.showFile(block, el, context);
		else await this.show({ language: "abc", text, notation }, el, context);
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
