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
const PROGRAM = readFileSync("main.js", "utf8");

// The variables the plugin takes from Obsidian's themes.
const THEME = `
	:root { --text-normal: rgb(34, 34, 34); --background-primary: rgb(255, 255, 255);
		--text-muted: rgb(110, 110, 110); --font-text: serif; --size-4-4: 16px; }
	.theme-dark { --text-normal: rgb(218, 218, 218); --background-primary: rgb(30, 30, 30); }
	body { margin: 0; background: var(--background-primary); }
	main { max-width: 700px; margin: 0 auto; padding: 0 16px; }`;

async function start(page: Page, saved: unknown = null): Promise<void> {
	await page.route("http://vault.test/", (route) =>
		route.fulfill({
			contentType: "text/html",
			body: `<!doctype html><style>${THEME}${readFileSync("styles.css", "utf8")}</style><main></main>`,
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

const show = (page: Page, source: string, note = "Songs/Practice.md") =>
	page.evaluate(([note, source]) => (window as any).showBlock(note, source), [note, source] as const);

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
	const note = await page.locator("main > div").boundingBox();
	await expect.poll(async () => (await strips(page).first().boundingBox())?.width).toBe(note?.width);
	expect(await wide(page)).toBe(false);
	await expect(page.getByRole("img", { name: /OxiGuitar Test Song/ })).toBeVisible();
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
	await expect.poll(async () => (await drawn()).at(-1)).toBe(false);
	expect((await drawn())[0]).toBe(true);
	// Its room is kept: scrolling to the end doesn't move the page.
	const height = () => page.evaluate(() => document.documentElement.scrollHeight);
	const before = await height();
	await strips(page).last().scrollIntoViewIfNeeded();
	await expect.poll(async () => (await drawn()).at(-1)).toBe(true);
	expect(await height()).toBe(before);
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
		await show(page, wrong);
		await expect(message).toContainText("one .gp file");
	}
	await page.evaluate(() => (window as any).vault.put("Songs/text.gp", btoa("not a song")));
	await show(page, "text.gp");
	await expect(message).toHaveText("Songs/text.gp: not a file format OxiGuitar knows");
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

test("follows the theme without drawing again", async ({ page }) => {
	await start(page);
	await show(page, "Tabs/song.gp");
	const ink = page.locator("path.oxiguitar-fill-ink").first();
	await expect(ink).toHaveCSS("fill", "rgb(34, 34, 34)");
	const element = await ink.elementHandle();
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
