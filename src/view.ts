// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import { MarkdownRenderChild, type TAbstractFile } from "obsidian";
import { drawTab } from "./draw";
import type OxiGuitarPlugin from "./main";
import { engraverSettings } from "./settings";

/**
 * The width a tab is first engraved for until one has been on the screen:
 * Obsidian's readable line length.
 */
const READABLE_WIDTH = 700;

/** One code block's tab. */
export class TabView extends MarkdownRenderChild {
	/** The last width a tab was shown at, for the next one to start with. */
	private static lastWidth = READABLE_WIDTH;

	private width = TabView.lastWidth;
	/** The song open in the worker; null when the file must be read (again). */
	private song: number | null = null;
	private unloaded = false;
	/** Whether something changed since the drawing under way began. */
	private stale = false;
	private drawing: Promise<void> | null = null;

	constructor(
		containerEl: HTMLElement,
		private readonly plugin: OxiGuitarPlugin,
		private readonly path: string,
	) {
		super(containerEl);
	}

	override onload(): void {
		const { vault } = this.plugin.app;
		const reread = (file: TAbstractFile, oldPath?: string) => {
			if (file.path === this.path || oldPath === this.path) this.reread();
		};
		// "create" too: with a synced vault the song often arrives after the note.
		this.registerEvent(vault.on("create", reread));
		this.registerEvent(vault.on("modify", reread));
		this.registerEvent(vault.on("delete", reread));
		this.registerEvent(vault.on("rename", reread));

		const resized = new ResizeObserver(([entry]) => {
			if (entry) this.resize(Math.floor(entry.contentRect.width));
		});
		resized.observe(this.containerEl);
		this.register(() => resized.disconnect());
	}

	override onunload(): void {
		this.unloaded = true;
		this.closeSong();
	}

	/**
	 * Draws the tab as things now are. Changes during a drawing are answered
	 * by one more drawing after it, however many they are, so dragging a
	 * window's edge or a slider never queues work up.
	 */
	refresh(): Promise<void> {
		this.stale = true;
		this.drawing ??= this.drawUntilFresh().finally(() => (this.drawing = null));
		return this.drawing;
	}

	private reread(): void {
		this.closeSong();
		void this.refresh();
	}

	private resize(width: number): void {
		// No width: the tab is in a hidden pane, and is told when it shows.
		if (width === 0 || width === this.width) return;
		this.width = TabView.lastWidth = width;
		void this.refresh();
	}

	private closeSong(): void {
		if (this.song !== null) this.plugin.renderer.close(this.song);
		this.song = null;
	}

	private async drawUntilFresh(): Promise<void> {
		while (this.stale && !this.unloaded) {
			this.stale = false;
			try {
				await this.draw();
			} catch (error) {
				this.say(`${this.path}: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
	}

	private async draw(): Promise<void> {
		const { app, renderer, settings } = this.plugin;
		if (this.song === null) {
			const file = app.vault.getFileByPath(this.path);
			if (!file) {
				this.say(`${this.path} is not in this vault.`);
				return;
			}
			const song = await renderer.open(await app.vault.readBinary(file));
			// Changed or closed while it was read: this one is out of date.
			if (this.stale || this.unloaded) {
				renderer.close(song);
				return;
			}
			this.song = song;
		}
		const tab = await renderer.engrave(this.song, engraverSettings(settings), this.width);
		if (!this.unloaded) drawTab(this.containerEl, tab, settings);
	}

	private say(message: string): void {
		this.containerEl.className = "oxiguitar";
		this.containerEl.replaceChildren(createDiv({ cls: "oxiguitar-message", text: message }));
	}
}
