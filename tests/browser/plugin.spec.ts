// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// The built plugin in a real browser: its worker, its WebAssembly module and
// its style sheet, with a stand-in for Obsidian (obsidian.js).

import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const read = (path: string) => readFileSync(path).toString("base64");
const SONG = read("fixtures/oxiguitar-test-song.gp");
const reference = (name: string) => read(`fixtures/reference/${name}.gp`);
const LONG = reference("page-breaks");
const ALPHATEX = readFileSync("fixtures/warm-up.atex", "utf8");
const COPIED = readFileSync("fixtures/copied-bars.atex", "utf8");
const COPIED_MUSICXML = readFileSync("fixtures/copied-bars.musicxml", "utf8");
const MUSICXML = read("fixtures/three-parts.musicxml");
const COMPRESSED = read("fixtures/three-parts.mxl");
const TUNES = readFileSync("fixtures/tunes.abc", "utf8");
const COPIED_ABC = readFileSync("fixtures/copied-beats.abc", "utf8");
const PROGRAM = readFileSync("main.js", "utf8");

// Obsidian's variables and the shapes of what stands around a code block.
const THEME = `
	:root { --text-normal: rgb(34, 34, 34); --background-primary: rgb(255, 255, 255);
		--text-muted: rgb(110, 110, 110); --font-text: serif; --size-4-4: 16px; --p-spacing: 16px; }
	.theme-dark { --text-normal: rgb(218, 218, 218); --background-primary: rgb(30, 30, 30); }
	body { margin: 0; background: var(--background-primary); color: var(--text-normal); font: 16px/1.5 serif; }
	main { max-width: 700px; margin: 0 auto; padding: 0 16px; }
	p, table, ul { margin-block: var(--p-spacing); }
	.callout { background: rgba(8, 109, 221, 0.1); padding: 12px 12px 12px 24px; border-radius: 4px; }
	blockquote { margin: 16px 0; padding-left: 24px; border-left: 2px solid rgb(8, 109, 221); }`;

// A tab is one thing among a note's others, never a page of its own, so every
// test shows its tab inside this note. The empty divs are where code blocks go.
const NOTE = `
	<h1>Practice</h1>
	<p id="before">Slow at first, then with the <strong>metronome</strong> at <code>96</code>.</p>
	<div id="here"></div>
	<p id="after">The bend in bar one goes up a whole tone. See <a href="#">Bends</a>.</p>
	<h2>This week</h2>
	<ul><li>Alternate picking<div id="in-list"></div></li><li>Scales</li></ul>
	<div class="callout"><p>Watch the third finger:</p><div id="in-callout"></div><p>Then rest.</p></div>
	<blockquote><p>Play it like you mean it.</p><div id="in-quote"></div></blockquote>
	<table><tr><th>Day</th><th>Tempo</th></tr><tr><td>Monday</td><td>80</td></tr></table>
	<pre><code>an ordinary code block</code></pre>
	<div id="at-end"></div>
	<p id="last">More on Thursday.</p>`;

async function start(page: Page, saved: unknown = null): Promise<void> {
	await page.route("http://vault.test/", (route) =>
		route.fulfill({
			contentType: "text/html",
			body: `<!doctype html><style>${THEME}${readFileSync("styles.css", "utf8")}</style><main>${NOTE}</main>`,
		}),
	);
	await page.goto("http://vault.test/");
	await page.addScriptTag({ path: "tests/browser/obsidian.js" });
	await page.evaluate(
		async ([program, saved, song, long]) => {
			const w = window as any;
			w.vault.put("Songs/Tabs/song.gp", song);
			w.vault.put("Songs/Tabs/long.gp", long);
			await w.startPlugin(program, saved);
		},
		[PROGRAM, saved, SONG, LONG] as const,
	);
}

const show = (page: Page, source: string, note = "Songs/Practice.md", place = "#here") =>
	page.evaluate(
		([note, source, place]) => (window as any).showBlock(note, source, place),
		[note, source, place] as const,
	);

const showIn = (language: string) => (page: Page, source: string, place = "#here") =>
	page.evaluate(
		([source, place, language]) =>
			(window as any).showBlock("Songs/Practice.md", source, place, language),
		[source, place, language] as const,
	);
const showAlphatex = showIn("alphatex");
const showAbc = showIn("abc");
const showMusicxml = showIn("musicxml");

const put = (page: Page, path: string, file: string) =>
	page.evaluate(([path, file]) => (window as any).vault.put(path, file), [path, file] as const);

const set = (page: Page, key: string, value: unknown) =>
	page.evaluate(
		([key, value]) => (window as any).plugin.tab.setControlValue(key, value),
		[key, value] as const,
	);

const strips = (page: Page) => page.locator(".oxiguitar-strip");
const text = (page: Page, words: string) => page.locator("svg text", { hasText: words });
const wide = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test("shows a tab as wide as the note", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/song.gp\n");
	await expect(text(page, "OxiGuitar Test Song")).toBeVisible();
	const note = await page.locator("#before").boundingBox();
	await expect.poll(async () => (await strips(page).first().boundingBox())?.width).toBe(note?.width);
	expect(await wide(page)).toBe(false);
	await expect(page.getByRole("img", { name: /OxiGuitar Test Song/ })).toBeVisible();
	// Obsidian would show one as a tooltip over the tab.
	await expect(page.locator(".oxiguitar [aria-label]")).toHaveCount(0);
	await page.screenshot({ path: `target/screens/${test.info().project.name}.png` });
});

test("skips what is off the screen", async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 600 });
	await start(page, { zoom: 2 });
	await show(page, "Tabs/long.gp");
	await expect(strips(page).first()).toBeVisible();
	const drawn = () =>
		strips(page).evaluateAll((all) =>
			all.map((el) => el.firstElementChild?.checkVisibility({ contentVisibilityAuto: true })),
		);
	// A browser finds out which strips are on the screen a frame after they
	// are put there; until then it draws none.
	const ends = async () => [(await drawn()).at(0), (await drawn()).at(-1)];
	await expect.poll(ends).toEqual([true, false]);
	// Its room is kept: scrolling to the end doesn't move the page.
	const height = () => page.evaluate(() => document.documentElement.scrollHeight);
	const before = await height();
	await strips(page).last().scrollIntoViewIfNeeded();
	await expect.poll(async () => (await drawn()).at(-1)).toBe(true);
	expect(await height()).toBe(before);
});

test("stands among the note's other text", async ({ page }) => {
	await start(page);
	const others = page.locator("main h1, main h2, main p, main ul, main table, main pre, main strong");
	const looks = () =>
		others.evaluateAll((all) =>
			all.map((el) => {
				const { font, color, margin, textAlign } = getComputedStyle(el);
				return [font, color, margin, textAlign].join(" ");
			}),
		);
	const before = await looks();
	const places = ["#here", "#in-list", "#in-callout", "#in-quote", "#at-end"];
	const songs = ["Tabs/song.gp", "Tabs/long.gp"];
	for (const [i, place] of places.entries()) {
		await show(page, songs[i % 2] ?? "", "Songs/Practice.md", place);
	}
	const tabs = page.locator(".oxiguitar");
	await expect(tabs).toHaveCount(places.length);

	// Each as wide as the room it stands in, which a list or a callout narrows.
	const rooms = () =>
		tabs.evaluateAll((all) =>
			all.map((el) => {
				const strip = el.querySelector(".oxiguitar-strip")?.getBoundingClientRect();
				return Math.abs((strip?.width ?? 0) - el.getBoundingClientRect().width) < 1;
			}),
		);
	await expect.poll(rooms).toEqual(places.map(() => true));
	expect(await wide(page)).toBe(false);

	// What stands before and after keeps clear of it, and keeps its looks.
	const clear = await page.evaluate(() =>
		[...document.querySelectorAll(".oxiguitar")].every((tab) => {
			const block = tab.closest("[class^=block-language]");
			const box = tab.getBoundingClientRect();
			const above = block?.previousElementSibling?.getBoundingClientRect();
			const below = block?.nextElementSibling?.getBoundingClientRect();
			return (!above || above.bottom + 8 <= box.top) && (!below || below.top - 8 >= box.bottom);
		}),
	);
	expect(clear).toBe(true);
	expect(await looks()).toEqual(before);

	// In a callout the callout's colour shows through: no box behind a number.
	await expect(page.locator(".callout .oxiguitar-sheet")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
	await expect(page.locator(".oxiguitar-fill-page")).toHaveCount(0);

	// Five tabs, one worker.
	expect(page.workers()).toHaveLength(1);
	await page.screenshot({
		path: `target/screens/${test.info().project.name}-note.png`,
		fullPage: true,
	});
});

test("changing one tab's song leaves the others alone", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/song.gp");
	await show(page, "Tabs/long.gp", "Songs/Practice.md", "#in-callout");
	const other = page.locator(".oxiguitar").first();
	const drawn = await other.locator("svg").first().elementHandle();
	await page.evaluate((song) => (window as any).vault.put("Songs/Tabs/long.gp", song), SONG);
	await expect(page.locator(".callout svg text", { hasText: "OxiGuitar Test Song" })).toBeVisible();
	expect(await drawn?.evaluate((el) => el.isConnected)).toBe(true);
});

test("finds the file from the note's folder", async ({ page }) => {
	await start(page);
	for (const [note, source] of [
		["Songs/Practice.md", "Tabs/song.gp"],
		["Songs/Practice.md", "./Tabs/song.gp"],
		["Songs/Notes/Deep/Practice.md", "../../Tabs/song.gp"],
		["Songs/Tabs/Practice.md", "song.gp"],
		["Practice.md", "Songs/Tabs/song.gp"],
	] as const) {
		await show(page, source, note);
		await expect(text(page, "OxiGuitar Test Song")).toBeVisible();
		await page.evaluate(() => (window as any).closeBlock());
	}
});

test("says what is wrong", async ({ page }) => {
	await start(page);
	const message = page.locator(".oxiguitar-message").last();
	await show(page, "none.gp");
	await expect(message).toHaveText("Songs/none.gp is not in this vault.");
	for (const wrong of ["", "a.gp\nb.gp", "../../outside.gp"]) {
		await page.evaluate(() => (window as any).closeBlock());
		await show(page, wrong);
		await expect(message).toContainText("one .gp or .abc file");
	}
	await page.evaluate(() => (window as any).vault.put("Songs/text.gp", btoa("not a song")));
	await page.evaluate(() => (window as any).closeBlock());
	await show(page, "text.gp");
	await expect(message).toHaveText("Songs/text.gp: not a file format OxiGuitar knows");
});

test("shows alphaTex written in the note", async ({ page }) => {
	await start(page);
	await showAlphatex(page, ALPHATEX);
	await expect(text(page, "Warm-up")).toBeVisible();
	const note = await page.locator("#before").boundingBox();
	await expect.poll(async () => (await strips(page).first().boundingBox())?.width).toBe(note?.width);
	// Among others, a file's too, with the same settings and one worker.
	await showAlphatex(page, ":8 5.1 8.1 5.2 8.2 5.3 7.3 5.4 7.4 |", "#in-callout");
	await show(page, "Tabs/song.gp", "Songs/Practice.md", "#at-end");
	await expect(page.locator(".oxiguitar")).toHaveCount(3);
	expect(page.workers()).toHaveLength(1);
	// Nothing was read from the vault for it, and a change there isn't its.
	expect(await page.evaluate(() => (window as any).vault.reads)).toBe(1);
	expect(await wide(page)).toBe(false);
	await page.screenshot({
		path: `target/screens/${test.info().project.name}-alphatex.png`,
		fullPage: true,
	});
	await set(page, "header", false);
	await expect(text(page, "Warm-up")).toHaveCount(0);
});

test("shows bars copied from OxiGuitar and nothing else", async ({ page }) => {
	await start(page);
	// Pasted as they are, with the settings as they come.
	await showAlphatex(page, COPIED);
	await expect(strips(page).first()).toBeVisible();
	// No text field, and no room for a header over the music.
	await expect(page.locator(".oxiguitar svg text")).toHaveCount(0);
	await page.locator(".oxiguitar").screenshot({
		path: `target/screens/${test.info().project.name}-copied.png`,
	});
	// The other way round: a word less, and the tuning is there.
	const height = async () => (await page.locator(".oxiguitar-sheet").boundingBox())?.height ?? 0;
	const alone = await height();
	await page.evaluate(() => (window as any).closeBlock());
	await showAlphatex(page, COPIED.replaceAll(" { hide }", ""));
	await expect.poll(height).toBeGreaterThan(alone);
});

test("says where alphaTex is wrong", async ({ page }) => {
	await start(page);
	const message = page.locator(".oxiguitar-message").last();
	await showAlphatex(page, ":8 3.3 5.3 |\n7.3{zz} 5.3");
	await expect(message).toContainText("alphaTex: line 2, column 5");
	await page.evaluate(() => (window as any).closeBlock());
	await showAlphatex(page, " \n");
	await expect(message).toContainText("Write alphaTex here");
});

test("shows ABC written in the note", async ({ page }) => {
	await start(page);
	await showAbc(page, "K:G\nGABc dedB | dedB dedB | c2 ec B2 dB | A4 G4 |]\n");
	await expect(strips(page).first()).toBeVisible();
	// No title, so no header: only the music.
	await expect(page.locator(".oxiguitar svg text")).toHaveCount(0);
	await showAbc(page, TUNES, "#in-callout");
	await expect(text(page, "The Folded Corner")).toBeVisible();
	// A songbook shows its first song.
	await expect(text(page, "Ink on Both Hands")).toHaveCount(0);
	expect(await page.evaluate(() => (window as any).vault.reads)).toBe(0);
	expect(page.workers()).toHaveLength(1);
	expect(await wide(page)).toBe(false);
	await page.screenshot({
		path: `target/screens/${test.info().project.name}-abc.png`,
		fullPage: true,
	});
});

test("shows an ABC file named by its path, and follows it", async ({ page }) => {
	await start(page);
	const put = (path: string, words: string) =>
		page.evaluate(
			([path, song]) => (window as any).vault.put(path, song),
			[path, Buffer.from(words, "utf8").toString("base64")] as const,
		);
	await put("Songs/Tabs/my tunes.abc", TUNES);
	const folded = text(page, "The Folded Corner");
	for (const show of [showAbc, showIn("oxiguitar")]) {
		await show(page, "Tabs/my tunes.abc\n");
		await expect(folded).toBeVisible();
		await page.evaluate(() => (window as any).closeBlock());
	}
	await showAbc(page, "Tabs/my tunes.abc");
	await put("Songs/Tabs/my tunes.abc", TUNES.replace("The Folded Corner", "The Torn Page"));
	await expect(text(page, "The Torn Page")).toBeVisible();
	await expect(folded).toHaveCount(0);
	await page.evaluate(() => (window as any).vault.remove("Songs/Tabs/my tunes.abc"));
	const message = page.locator(".oxiguitar-message");
	await expect(message).toHaveText("Songs/Tabs/my tunes.abc is not in this vault.");
	// Music that ends like a file's name is music.
	await page.evaluate(() => (window as any).closeBlock());
	await showAbc(page, "K:C\nCDE | F.a.b.c");
	await expect(strips(page).first()).toBeVisible();
	await page.evaluate(() => (window as any).closeBlock());
	await showAbc(page, "\n");
	await expect(message).toContainText("Write ABC here");
});

test("shows beats copied from OxiGuitar as ABC and nothing else", async ({ page }) => {
	await start(page);
	await showAbc(page, COPIED_ABC);
	await expect(strips(page)).toHaveCount(1);
	await expect(page.locator(".oxiguitar svg text")).toHaveCount(0);
	await page.locator(".oxiguitar").screenshot({
		path: `target/screens/${test.info().project.name}-copied-abc.png`,
	});
});

test("pastes ABC copied from OxiGuitar as a code block", async ({ page }) => {
	await start(page);
	const paste = (text: string, copied = COPIED_ABC) =>
		page.evaluate(([text, copied]) => (window as any).paste(text, copied), [text, copied] as const);
	const block = (prefix = "") =>
		["```abc", ...COPIED_ABC.trimEnd().split("\n"), "```", ""].join(`\n${prefix}`);
	for (const [text, pasted] of [
		["|", `${block()}|`],
		["Before\n|\nAfter", `Before\n${block()}|\nAfter`],
		// In the middle of a line, on lines of its own.
		["Slow, | then fast", `Slow, \n${block()}| then fast`],
		// Whatever is selected gives way.
		["Before\n|old\nlines|", `Before\n${block()}|`],
		// Part of the quote, the callout or the list item it is in.
		["> [!tip] Third finger\n> |", `> [!tip] Third finger\n> ${block("> ")}|`],
		["> Like this:|", `> Like this:\n> ${block("> ")}|`],
		["- Scales|", `- Scales\n  ${block("  ")}|`],
		["  12. Scales|", `  12. Scales\n      ${block("      ")}|`],
		["- |", `- ${block("  ")}|`],
		// After a code block, and after code within a line.
		["```\ncode\n```\n|", `\`\`\`\ncode\n\`\`\`\n${block()}|`],
		["``` a ``` b\n|", `\`\`\` a \`\`\` b\n${block()}|`],
		// Into a code block that is there, as it is.
		["```abc\n|\n```", `\`\`\`abc\n${COPIED_ABC}|\n\`\`\``],
		["> ~~~~ js\n> ~~~\n> |", `> ~~~~ js\n> ~~~\n> ${COPIED_ABC}|`],
	] as const) {
		expect(await paste(text), text).toBe(pasted);
	}
	// From Windows, where a line of the clipboard may end in two characters.
	expect(await paste("|", COPIED_ABC.replaceAll("\n", "\r\n"))).toBe(`${block()}|`);
	// Other ABC, and other text, is Obsidian's to paste.
	for (const other of [TUNES, "I play OxiGuitar ABC tunes", "```abc\nabc\n```"]) {
		expect(await paste("a |b", other)).toBe(`a ${other}|b`);
	}
});

test("shows bars pasted from OxiGuitar as MusicXML and nothing else", async ({ page }) => {
	await start(page);
	await showMusicxml(page, COPIED_MUSICXML);
	await expect(strips(page).first()).toBeVisible();
	// The section that starts there is the song's own mark on these bars.
	await expect(page.locator(".oxiguitar svg text")).toHaveText(["Verse"]);
	await expect(page.locator(".oxiguitar-message")).toHaveCount(0);
	const note = await page.locator("#before").boundingBox();
	await expect.poll(async () => (await strips(page).first().boundingBox())?.width).toBe(note?.width);
	expect(await page.evaluate(() => (window as any).vault.reads)).toBe(0);
	await page.locator(".oxiguitar").screenshot({
		path: `target/screens/${test.info().project.name}-pasted-musicxml.png`,
	});
});

test("shows a MusicXML file, compressed or not", async ({ page }) => {
	await start(page);
	await put(page, "Songs/Scores/plain.musicxml", MUSICXML);
	await put(page, "Songs/Scores/older.xml", MUSICXML);
	await put(page, "Songs/Scores/small.mxl", COMPRESSED);
	const drawn: string[] = [];
	const room = (await page.locator("#before").boundingBox())?.width;
	for (const path of ["Scores/plain.musicxml\n", "./Scores/older.xml", "Scores/small.mxl"]) {
		await showMusicxml(page, path);
		await expect(text(page, "OxiGuitar Test Song")).toBeVisible();
		await expect.poll(async () => (await strips(page).first().boundingBox())?.width).toBe(room);
		const lines = page.locator(".oxiguitar path");
		drawn.push(await lines.evaluateAll((all) => all.map((el) => el.getAttribute("d")).join()));
		await page.evaluate(() => (window as any).closeBlock());
	}
	expect(new Set(drawn).size).toBe(1);
	// It is followed as any file is.
	await showMusicxml(page, "Scores/late.mxl");
	const message = page.locator(".oxiguitar-message");
	await expect(message).toHaveText("Songs/Scores/late.mxl is not in this vault.");
	await put(page, "Songs/Scores/late.mxl", COMPRESSED);
	await expect(text(page, "OxiGuitar Test Song")).toBeVisible();
	await page.screenshot({
		path: `target/screens/${test.info().project.name}-musicxml.png`,
		fullPage: true,
	});
});

test("says what is wrong with MusicXML", async ({ page }) => {
	await start(page);
	const message = page.locator(".oxiguitar-message").last();
	await showMusicxml(page, "<score-partwise>");
	await expect(message).toContainText("MusicXML: ");
	for (const wrong of ["", "a.mxl\nb.mxl", "../../outside.mxl"]) {
		await page.evaluate(() => (window as any).closeBlock());
		await showMusicxml(page, wrong);
		await expect(message).toContainText("Paste MusicXML here");
	}
	await put(page, "Songs/text.mxl", btoa("not a song"));
	await page.evaluate(() => (window as any).closeBlock());
	await showMusicxml(page, "text.mxl");
	await expect(message).toContainText("Songs/text.mxl: ");
});

test("a tag says what its block shows", async ({ page }) => {
	await start(page);
	await put(page, "Songs/Scores/small.mxl", COMPRESSED);
	const TUNE = "K:G\nGABc dedB | dedB dedB |]";
	const blocks = [
		["oxiguitar", "Tabs/song.gp"],
		["musicxml", "Scores/small.mxl"],
		["musicxml", COPIED_MUSICXML],
		["alphatex", ALPHATEX],
		["abc", TUNE],
	] as const;
	const drawn = async (language: string, source: string) => {
		await showIn(language)(page, source);
		await expect(strips(page).first()).toBeVisible();
		await expect(page.locator(".oxiguitar-message")).toHaveCount(0);
		const lines = page.locator(".oxiguitar path");
		const paths = await lines.evaluateAll((all) => all.map((el) => el.getAttribute("d")).join());
		await page.evaluate(() => (window as any).closeBlock());
		return paths;
	};
	for (const [language, source] of blocks) {
		// The tag does what the setting does, for one block.
		const as: Record<string, string> = {};
		for (const notation of ["both", "standard", "tab"]) {
			await set(page, "notation", notation);
			as[notation] = await drawn(language, source);
		}
		expect(new Set(Object.values(as)).size, language).toBe(3);
		for (const [tag, notation] of [
			["show: tab", "tab"],
			["show: score", "standard"],
			["Show:scores ", "standard"],
			["show: both", "both"],
		] as const) {
			const what = `${language}, ${tag}`;
			expect(await drawn(language, `${tag}\n${source}`), what).toBe(as[notation]);
			expect(await drawn(language, `\n${source.trimEnd()}\n${tag}\n`), what).toBe(as[notation]);
		}
	}
	// Whatever the settings say, and only for its own block.
	await set(page, "notation", "both");
	await showAbc(page, `show: tab\n${TUNE}`);
	await showAbc(page, TUNE, "#at-end");
	const sheets = page.locator(".oxiguitar-sheet");
	await expect(sheets).toHaveCount(2);
	const [tagged = 0, plain = 0] = await sheets.evaluateAll((all) => all.map((el) => el.clientHeight));
	expect(plain).toBeGreaterThan(tagged);
	await page.screenshot({ path: `target/screens/${test.info().project.name}-tags.png`, fullPage: true });
});

test("says what a tag can be, and keeps the lines' numbers", async ({ page }) => {
	await start(page);
	const message = page.locator(".oxiguitar-message").last();
	for (const wrong of ["show: piano", "show:", "show: tab both"]) {
		await show(page, `${wrong}\nTabs/song.gp`);
		await expect(message).toHaveText("Write show: tab, show: score or show: both here.");
		await page.evaluate(() => (window as any).closeBlock());
	}
	// A tag with nothing to show is an empty block.
	await showAbc(page, "show: both");
	await expect(message).toContainText("Write ABC here");
	await page.evaluate(() => (window as any).closeBlock());
	await showAlphatex(page, "show: both\n:8 3.3 5.3 |\n7.3{zz} 5.3");
	await expect(message).toContainText("alphaTex: line 3, column 5");
});

test("leaves a language to a plugin that has it already", async ({ page }) => {
	await page.addInitScript(() => ((window as any).taken = new Set(["musicxml", "alphatex"])));
	await start(page);
	await showAbc(page, TUNES);
	await expect(text(page, "The Folded Corner")).toBeVisible();
	await show(page, "Tabs/song.gp", "Songs/Practice.md", "#at-end");
	await expect(text(page, "OxiGuitar Test Song")).toBeVisible();
});

test("follows the file: arrives, changes, goes", async ({ page }) => {
	await start(page);
	await show(page, "late.gp");
	await expect(page.locator(".oxiguitar-message")).toBeVisible();
	const put = (song: string) =>
		page.evaluate((song) => (window as any).vault.put("Songs/late.gp", song), song);
	await put(SONG);
	await expect(text(page, "OxiGuitar Test Song")).toBeVisible();
	await put(LONG);
	await expect(text(page, "OxiGuitar Test Song")).toHaveCount(0);
	await expect(strips(page).first()).toBeVisible();
	await page.evaluate(() => (window as any).vault.remove("Songs/late.gp"));
	await expect(page.locator(".oxiguitar-message")).toBeVisible();
});

test("follows the note's width without reading the file again", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/song.gp");
	const tall = async () => (await page.locator(".oxiguitar-sheet").boundingBox())?.height ?? 0;
	await page.evaluate(() => (window as any).closeBlock());
	await page.setViewportSize({ width: 700, height: 900 });
	await show(page, "Tabs/long.gp");
	await expect.poll(async () => (await strips(page).first().boundingBox())?.width).toBe(668);
	const before = await tall();
	await page.setViewportSize({ width: 420, height: 900 });
	await expect.poll(async () => (await strips(page).first().boundingBox())?.width).toBe(388);
	await expect.poll(tall).toBeGreaterThan(before);
	expect(await page.evaluate(() => (window as any).vault.reads)).toBe(2);
});

test("follows the width in a window of its own", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/long.gp");
	// Drawn again once: what Obsidian put on the element must outlive that.
	await set(page, "zoom", 1.1);
	await expect(strips(page).first()).toBeVisible();
	// A frame has a window of its own, as a pop-out does.
	const width = await page.evaluate(async () => {
		const frame = document.body.appendChild(document.createElement("iframe"));
		frame.style.width = "500px";
		const tab = document.querySelector(".oxiguitar")?.parentElement as HTMLElement;
		// Browsers let one window watch a frame's elements, but not a pop-out's:
		// what counts is that the tab is watched by its own window.
		const own = frame.contentWindow as any;
		own.ResizeObserver = class extends own.ResizeObserver {
			override observe(el: Element) {
				(window as any).watched = el === tab;
				super.observe(el);
			}
		};
		frame.contentDocument?.body.append(tab);
		tab.dispatchEvent(new Event("window-migrated"));
		frame.style.width = "420px";
		(window as any).tab = tab;
		return tab.clientWidth;
	});
	const engraved = () =>
		page.evaluate(() =>
			parseInt((window as any).tab.querySelector(".oxiguitar-strip").style.getPropertyValue("--oxiguitar-width")),
		);
	expect(width).toBeLessThan(430);
	expect(await page.evaluate(() => (window as any).watched)).toBe(true);
	await expect.poll(async () => Math.abs((await engraved()) - width) <= 1).toBe(true);
});

test("follows the theme without drawing again", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/song.gp");
	const ink = page.locator("path.oxiguitar-fill-ink").first();
	await expect(ink).toHaveCSS("fill", "rgb(34, 34, 34)");
	const element = await ink.elementHandle();
	await expect(page.locator(".oxiguitar-sheet")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
	await page.evaluate(() => document.body.classList.add("theme-dark"));
	await expect(ink).toHaveCSS("fill", "rgb(218, 218, 218)");
	expect(await element?.evaluate((el) => el.isConnected)).toBe(true);
	await set(page, "colours", "light");
	await expect(ink).toHaveCSS("fill", "rgb(26, 26, 26)");
	await expect(page.locator(".oxiguitar-sheet")).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("draws the text as the settings say", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/song.gp");
	const title = text(page, "OxiGuitar Test Song");
	await expect(title).toHaveCSS("font-family", "serif");
	const middle = async () => {
		const box = await title.boundingBox();
		return box ? Math.round(box.x + box.width / 2) : 0;
	};
	const centre = await middle();
	await set(page, "fields.title.listedFont", "other");
	await set(page, "fields.title.font", "Courier New");
	await set(page, "fields.title.bold", true);
	await set(page, "fields.title.italic", true);
	await set(page, "fields.title.underline", true);
	await set(page, "fields.title.size", 30);
	await set(page, "fields.title.ownColour", true);
	await set(page, "fields.title.colour", "#ff8c00");
	await expect(title).toHaveCSS("fill", "rgb(255, 140, 0)");
	await expect(title).toHaveCSS("font-family", /^"?Courier New"?, serif$/);
	await expect(title).toHaveCSS("font-weight", "700");
	await expect(title).toHaveCSS("font-style", "italic");
	await expect(title).toHaveCSS("text-decoration-line", "underline");
	await expect(title).toHaveAttribute("font-size", "30");
	// Another font, as wide as it likes, stays centred.
	expect(Math.abs((await middle()) - centre)).toBeLessThanOrEqual(1);
	await set(page, "fields.title.align", "left");
	await expect(title).toHaveAttribute("text-anchor", "start");
	await set(page, "fields.title.shown", false);
	await expect(title).toHaveCount(0);
});

test("every engraving setting changes the page", async ({ page }) => {
	await start(page);
	const songs = ["dynamics", "time-signatures", "eight-tracks", "hammer-on-pull-off", "page-breaks"];
	for (const name of songs) {
		await page.evaluate(
			([name, song]) => (window as any).vault.put(`${name}.gp`, song),
			[name, reference(name)] as const,
		);
	}
	const settings = await page.evaluate(() => (window as any).plugin.settings);
	for (const [song, key, value] of [
		["dynamics", "dynamics", true],
		["page-breaks", "barNumbers", "none"],
		["page-breaks", "barNumbers", "all"],
		["dynamics", "notation", "both"],
		["dynamics", "notation", "standard"],
		["time-signatures", "timeSymbolsTab", true],
		["hammer-on-pull-off", "hammerPullLetters", true],
		["dynamics", "zoom", 0.8],
		["eight-tracks", "tracks", "all-tab"],
		["eight-tracks", "tracks", "all"],
		["dynamics", "header", false],
		["dynamics", "layout", "page"],
		["page-breaks", "layout", "parchment"],
		["page-breaks", "layout", "horizontal"],
	] as const) {
		await show(page, `../${song}.gp`);
		const before = await page.locator(".oxiguitar").innerHTML();
		await set(page, key, value);
		const changed = async () => (await page.locator(".oxiguitar").innerHTML()) !== before;
		await expect.poll(changed, { message: `${key}: ${value}` }).toBe(true);
		await page.evaluate(() => (window as any).closeBlock());
		await set(page, key, settings[key]);
	}
});

test("symbols on the staff are a setting of their own", async ({ page }) => {
	await start(page, { notation: "both" });
	await page.evaluate((song) => (window as any).vault.put("time.gp", song), reference("time-signatures"));
	await show(page, "../time.gp");
	const before = await page.locator(".oxiguitar").innerHTML();
	await set(page, "timeSymbolsStaff", true);
	await expect
		.poll(async () => (await page.locator(".oxiguitar").innerHTML()) !== before)
		.toBe(true);
});

test("one long line scrolls by itself", async ({ page }) => {
	await start(page, { layout: "horizontal" });
	await show(page, "Tabs/long.gp");
	const line = page.locator(".oxiguitar-horizontal");
	await expect(line).toBeVisible();
	expect(await line.evaluate((el) => el.scrollWidth > 2 * el.clientWidth)).toBe(true);
	expect(await wide(page)).toBe(false);
	// Strips meet on whole pixels, so the staff lines show no seam.
	const edges = await strips(page).evaluateAll((all) =>
		all.map((el) => el.getBoundingClientRect()).map((r) => [r.left, r.right]),
	);
	const left = edges[0]?.[0] ?? 0;
	for (const [i, [start]] of edges.entries()) {
		if (i > 0) expect(start).toBe(edges[i - 1]?.[1]);
		expect(((start ?? 0) - left) % 1).toBe(0);
	}
});

test("settings are kept, and damaged ones ignored", async ({ page }) => {
	await start(page, { zoom: "big", layout: "page", fields: { title: { size: 40 }, artist: 3 }, old: 1 });
	const settings = () => page.evaluate(() => (window as any).plugin.settings);
	expect(await settings()).toMatchObject({
		zoom: 1,
		layout: "page",
		fields: { title: { size: 40, shown: true, colour: null }, artist: { size: 13 } },
	});
	expect(await settings()).not.toHaveProperty("old");
	await set(page, "fields.title.colour", "#112233");
	const saved = await page.evaluate(() => (window as any).plugin.saved);
	expect(saved.fields.title).toMatchObject({ size: 40, colour: "#112233" });
});

test("the settings tab reads and offers every setting", async ({ page }) => {
	await start(page);
	const missing = await page.evaluate(() => {
		const { tab, settings } = (window as any).plugin;
		const controls = (items: any[]): any[] =>
			items.flatMap((item) => (item.items ? controls(item.items) : [item.control]));
		const all = controls(tab.getSettingDefinitions());
		const wrong = all
			.filter((c) => {
				const value = tab.getControlValue(c.key);
				// A field without a colour of its own has none to show yet.
				if (c.type === "color") return value !== null;
				return value === undefined || (c.type === "dropdown" && !(value in c.options));
			})
			.map((c) => c.key);
		const keys = new Set(all.map((c) => c.key));
		const expected = Object.keys(settings).filter((k) => k !== "fields");
		for (const [field, style] of Object.entries(settings.fields))
			for (const part of Object.keys(style as object)) expected.push(`fields.${field}.${part}`);
		return [...wrong, ...expected.filter((k) => !keys.has(k))];
	});
	expect(missing).toEqual([]);
});

test("lists the fonts of the notes' window, not of the settings'", async ({ page }) => {
	await start(page);
	const listed = await page.evaluate(() => {
		const w = window as any;
		document.fonts.add(new FontFace("Loaded by a theme", "local(serif)"));
		// Obsidian on a computer opens its settings in a window of their own.
		w.activeDocument = document.implementation.createHTMLDocument();
		const page = w.plugin.tab.getSettingDefinitions().at(-1).items.find((i: any) => i.name === "Title");
		return Object.keys(page.items.find((i: any) => i.name === "Font").control.options);
	});
	expect(listed).toContain("Loaded by a theme");
});

test("a closed note leaves nothing behind", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/song.gp");
	await expect(strips(page).first()).toBeVisible();
	const left = await page.evaluate(() => {
		const w = window as any;
		w.closeBlock();
		return [w.vault.listeners.size, w.plugin.views.size];
	});
	expect(left).toEqual([0, 0]);
	const worker = page.workers()[0];
	expect(worker).toBeDefined();
	const stopped = worker?.waitForEvent("close");
	await page.evaluate(() => (window as any).plugin.unload());
	await stopped;
});

test("prints every strip", async ({ page, browserName }) => {
	test.skip(browserName !== "chromium", "only Chromium prints to a file");
	await start(page);
	await show(page, "Tabs/song.gp");
	await expect(strips(page).first()).toBeVisible();
	const pdf = await page.pdf({ path: `target/screens/${test.info().project.name}.pdf` });
	expect(pdf.length).toBeGreaterThan(20_000);
});

test("is drawn by the time it is scrolled to", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/long.gp");
	await show(page, "Tabs/song.gp", "Songs/Practice.md", "#in-callout");
	const callout = page.locator(".callout");
	await callout.scrollIntoViewIfNeeded();
	// The staff lines are there: some of the picture is as dark as the ink.
	const path = `target/screens/${test.info().project.name}-callout.png`;
	const shot = (await callout.screenshot({ path })).toString("base64");
	const dark = await page.evaluate(async (shot) => {
		const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
		const canvas = new OffscreenCanvas(image.width, image.height);
		const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
		context.drawImage(image, 0, 0);
		// Below the callout's first line of text, where only the tab is.
		const top = Math.round(image.height * 0.3);
		const { data } = context.getImageData(0, top, image.width, Math.round(image.height * 0.4));
		return data.filter((value, i) => i % 4 === 0 && value < 80).length;
	}, shot);
	expect(dark).toBeGreaterThan(2000);
});

test("the renderer is tested with the defaults the plugin has", async ({ page }) => {
	await start(page);
	const { colours: _, fields, ...engraver } = await page.evaluate(() => (window as any).plugin.settings);
	for (const style of Object.values(fields) as Record<string, unknown>[])
		for (const part of ["font", "bold", "italic", "underline"]) delete style[part];
	expect({ ...engraver, fields }).toEqual(
		JSON.parse(readFileSync("tests/default-settings.json", "utf8")),
	);
});
