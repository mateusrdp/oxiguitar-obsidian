// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// The little of Obsidian the plugin touches, for the browser tests: its DOM
// helpers, a vault in memory that tells of changes, and a note to show code
// blocks in. The plugin under test is the built main.js, untouched.

(() => {
	const fill = (el, { cls, text, attr } = {}) => {
		if (cls) el.setAttribute("class", cls);
		if (text) el.textContent = text;
		for (const [name, value] of Object.entries(attr ?? {})) el.setAttribute(name, value);
		return el;
	};
	window.activeDocument = document;
	window.createDiv = (options) => fill(document.createElement("div"), options);
	window.createSvg = (tag, options) =>
		fill(document.createElementNS("http://www.w3.org/2000/svg", tag), options);
	HTMLElement.prototype.createDiv = function (options) {
		return this.appendChild(window.createDiv(options));
	};
	HTMLElement.prototype.setCssProps = function (props) {
		for (const [name, value] of Object.entries(props)) this.style.setProperty(name, value);
	};

	Object.defineProperty(Node.prototype, "win", {
		get() {
			return this.ownerDocument.defaultView;
		},
	});
	// Obsidian tells an element that it is now in another window.
	HTMLElement.prototype.onWindowMigrated = function (listener) {
		// Obsidian finds out by a class it puts on the element.
		this.classList.add("node-insert-event");
		const told = () => this.classList.contains("node-insert-event") && listener(this.win);
		this.addEventListener("window-migrated", told);
		return () => this.removeEventListener("window-migrated", told);
	};

	class Component {
		cleanups = [];
		load() {
			return this.onload?.();
		}
		unload() {
			this.onunload?.();
			for (const cleanup of this.cleanups.splice(0)) cleanup();
		}
		register(cleanup) {
			this.cleanups.push(cleanup);
		}
		registerEvent(cleanup) {
			this.register(cleanup);
		}
	}

	class MarkdownRenderChild extends Component {
		constructor(containerEl) {
			super();
			this.containerEl = containerEl;
		}
	}

	class Vault {
		files = new Map();
		listeners = new Set();
		reads = 0;
		on(name, listener) {
			const entry = { name, listener };
			this.listeners.add(entry);
			return () => this.listeners.delete(entry);
		}
		tell(name, path, oldPath) {
			for (const l of this.listeners) if (l.name === name) l.listener({ path }, oldPath);
		}
		put(path, base64) {
			const name = this.files.has(path) ? "modify" : "create";
			this.files.set(path, Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
			this.tell(name, path);
		}
		remove(path) {
			this.files.delete(path);
			this.tell("delete", path);
		}
		getFileByPath(path) {
			return this.files.has(path) ? { path } : null;
		}
		async readBinary({ path }) {
			this.reads++;
			return this.files.get(path).slice().buffer;
		}
	}

	/** An editor's text, `|` where the caret is, or around what is selected. */
	class Editor {
		constructor(text) {
			const [before, ...rest] = text.split("|");
			this.before = before;
			this.after = rest.at(-1);
		}
		getCursor() {
			const lines = this.before.split("\n");
			return { line: lines.length - 1, ch: lines.at(-1).length };
		}
		getLine(line) {
			return (this.before + this.after).split("\n")[line];
		}
		replaceSelection(text) {
			this.before += text;
		}
	}

	class Workspace {
		containerEl = document.querySelector("main");
		listeners = new Map();
		on(name, listener) {
			this.listeners.set(name, listener);
			return () => this.listeners.delete(name);
		}
	}

	class Plugin extends Component {
		constructor(app, saved) {
			super();
			this.app = app;
			this.saved = saved;
		}
		async loadData() {
			return this.saved;
		}
		async saveData(data) {
			this.saved = JSON.parse(JSON.stringify(data));
		}
		registerMarkdownCodeBlockProcessor(language, handler) {
			// As Obsidian does when another plugin has the language.
			if (window.taken?.has(language)) throw new Error(`${language} is already registered`);
			(this.handlers ??= new Map()).set(language, handler);
		}
		addSettingTab(tab) {
			this.tab = tab;
		}
	}

	class PluginSettingTab {
		updates = 0;
		constructor(app) {
			this.app = app;
		}
		update() {
			this.updates++;
		}
	}

	const normalizePath = (path) => path.replace(/[\\/]+/g, "/").replace(/^\/|\/$/g, "");
	const obsidian = { MarkdownRenderChild, Plugin, PluginSettingTab, normalizePath };

	window.vault = new Vault();
	/** Starts the plugin with what its data file holds. */
	window.startPlugin = async (program, saved = null) => {
		const module = { exports: {} };
		new Function("module", "exports", "require", program)(module, module.exports, () => obsidian);
		window.plugin = new module.exports.default(
			{ vault: window.vault, workspace: new Workspace() },
			saved,
		);
		await window.plugin.load();
	};
	/** The text after pasting `copied` into `text`, where `|` is the caret. */
	window.paste = (text, copied) => {
		const editor = new Editor(text);
		const clipboardData = new DataTransfer();
		clipboardData.setData("text/plain", copied);
		const event = new ClipboardEvent("paste", { clipboardData, cancelable: true });
		window.plugin.app.workspace.listeners.get("editor-paste")(event, editor);
		// What nobody took is pasted by Obsidian itself.
		if (!event.defaultPrevented) editor.replaceSelection(copied);
		return `${editor.before}|${editor.after}`;
	};
	/** Shows a code block at `place` as Obsidian does: filled, then attached. */
	window.showBlock = async (note, source, place, language = "oxiguitar") => {
		const el = window.createDiv({ cls: `block-language-${language}` });
		const children = [];
		const context = {
			sourcePath: note,
			addChild: (child) => {
				children.push(child);
				child.load();
			},
		};
		await window.plugin.handlers.get(language)(source, el, context);
		document.querySelector(place).replaceWith(el);
		window.closeBlock = () => {
			for (const child of children) child.unload();
			el.replaceWith(window.createDiv({ attr: { id: place.slice(1) } }));
		};
	};
})();
