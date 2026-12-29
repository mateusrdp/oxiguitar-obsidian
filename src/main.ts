// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import { type MarkdownPostProcessorContext, Plugin } from "obsidian";
import { resolvePath } from "./paths";
import { Renderer } from "./renderer";
import { DEFAULT_SETTINGS, merge, type Settings } from "./settings";
import { OxiGuitarSettingTab } from "./settings-tab";
import { TabView } from "./view";

export default class OxiGuitarPlugin extends Plugin {
	override settings: Settings = DEFAULT_SETTINGS;
	readonly renderer = new Renderer();
	private readonly views = new Set<TabView>();

	override async onload(): Promise<void> {
		this.settings = merge(DEFAULT_SETTINGS, await this.loadData());
		this.registerMarkdownCodeBlockProcessor("oxiguitar", (source, el, context) =>
			this.show(source, el, context),
		);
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
	 * Obsidian waits for the promise before it prints a note or exports it
	 * to PDF, so the first drawing is in it.
	 */
	private async show(
		source: string,
		el: HTMLElement,
		context: MarkdownPostProcessorContext,
	): Promise<void> {
		const written = source.trim();
		const path = resolvePath(context.sourcePath, written);
		if (written === "" || written.includes("\n") || path === null) {
			el.createDiv({
				cls: "oxiguitar-message",
				text: "Write the path of one .gp file here, relative to this note.",
			});
			return;
		}
		const view = new TabView(el.createDiv(), this, path);
		this.views.add(view);
		view.register(() => this.views.delete(view));
		context.addChild(view);
		await view.refresh();
	}
}
