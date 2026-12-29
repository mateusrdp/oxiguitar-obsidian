import { defineConfig } from "@playwright/test";

// The engines Obsidian runs in: Chromium on Android and computers, WebKit on
// iPads. Chrome is the installed one, so only WebKit is downloaded:
// `npx playwright install --with-deps webkit`, then OXIGUITAR_WEBKIT=1.
const chrome = { browserName: "chromium", channel: "chrome" } as const;
const webkit = { browserName: "webkit" } as const;

// The screens people read tabs from: tablets of 10.1 and 13 inches, upright
// and turned, and then a phone.
const screen = (
	name: string,
	engine: typeof chrome | typeof webkit,
	width: number,
	height: number,
	deviceScaleFactor = 2,
) => ({
	name,
	use: { ...engine, viewport: { width, height }, deviceScaleFactor, hasTouch: true },
});

export default defineConfig({
	testDir: "tests/browser",
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	reporter: [["list"]],
	outputDir: "target/test-results",
	projects: [
		screen("tablet-10", chrome, 800, 1280),
		screen("tablet-10-turned", chrome, 1280, 800),
		screen("tablet-13", chrome, 1024, 1366),
		screen("tablet-13-turned", chrome, 1366, 1024),
		screen("phone", chrome, 390, 844, 3),
		...(process.env.OXIGUITAR_WEBKIT
			? [
					screen("ipad-13", webkit, 1024, 1366),
					screen("ipad-13-turned", webkit, 1366, 1024),
				]
			: []),
	],
});
