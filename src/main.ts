// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import { type MarkdownPostProcessorContext, Plugin } from "obsidian";
import { resolvePath } from "./paths";
import { Renderer } from "./renderer";
import { DEFAULT_SETTINGS, merge, type Settings } from "./settings";
import { OxiGuitarSettingTab } from "./settings-tab";
import { type Source, TabView } from "./view";

export default class OxiGuitarPlugin extends Plugin {
	override settings: Settings = DEFAULT_SETTINGS;
	readonly renderer = new Renderer();
	private readonly views = new Set<TabView>();

	override async onload(): Promise<void> {
		this.settings = merge(DEFAULT_SETTINGS, await this.loadData());
		this.registerMarkdownCodeBlockProcessor("oxiguitar", (source, el, context) =>
			this.showFile(source, el, context),
		);
		try {
			this.registerMarkdownCodeBlockProcessor("alphatex", (source, el, context) =>
				this.showAlphatex(source, el, context),
			);
		} catch {
			// Obsidian lets one plugin have a language. Where another one draws
			// alphaTex already, its blocks are its own and the files still ours.
		}
		this.addSettingTab(new OxiGuitarSettingTab(this.app, this));
		this.register(() => this.renderer.stop());
	}

	/** Keeps `settings` and draws the open tabs with them. */
	async change(settings: Settings): Promise<void> {
		this.settings = settings;
		for (const view of this.views) void view.refresh();
		await this.saveData(settings);
	}

	private async showFile(
		source: string,
		el: HTMLElement,
		context: MarkdownPostProcessorContext,
	): Promise<void> {
		const written = source.trim();
		const path = resolvePath(context.sourcePath, written);
		if (written === "" || written.includes("\n") || path === null) {
			say(el, "Write the path of one .gp file here, relative to this note.");
			return;
		}
		await this.show({ path }, el, context);
	}

	private async showAlphatex(
		source: string,
		el: HTMLElement,
		context: MarkdownPostProcessorContext,
	): Promise<void> {
		if (source.trim() === "") {
			say(el, "Write alphaTex here, such as 3.3 5.3 7.3 5.3");
			return;
		}
		await this.show({ alphatex: source }, el, context);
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

function say(el: HTMLElement, text: string): void {
	el.createDiv({ cls: "oxiguitar-message", text });
}
