// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import type { Layer, Sheet, Strip, Tab, Text } from "./messages";
import type { FieldKey, Settings } from "./settings";

/** How many sheets were ever drawn: each names its label by an id of its own. */
let sheets = 0;

export function drawTab(tab: Tab, settings: Settings): HTMLElement {
	const el = createDiv({
		cls: `oxiguitar oxiguitar-${settings.layout} oxiguitar-${settings.colours}`,
	});
	el.append(...tab.sheets.map((sheet) => drawSheet(sheet, tab.label, settings)));
	return el;
}

function drawSheet(sheet: Sheet, label: string, settings: Settings): HTMLElement {
	// For screen readers. Obsidian shows any `aria-label` as a tooltip, which
	// would cover the tab, so the label is a hidden element instead.
	const id = `oxiguitar-sheet-${++sheets}`;
	const el = createDiv({ cls: "oxiguitar-sheet", attr: { role: "img", "aria-labelledby": id } });
	el.append(createDiv({ text: label || "Guitar tab", attr: { id, hidden: "" } }));
	for (const strip of sheet.strips) el.append(drawStrip(strip, settings));
	return el;
}

function drawStrip(strip: Strip, settings: Settings): HTMLElement {
	const el = createDiv({ cls: "oxiguitar-strip" });
	// Its size is known before it is drawn, so the browser skips the strips
	// off the screen (styles.css, content-visibility) without the note
	// jumping as they come into sight.
	el.setCssProps({
		"--oxiguitar-width": `${strip.width}px`,
		"--oxiguitar-ratio": `${strip.width} / ${strip.height}`,
	});
	const svg = createSvg("svg", { attr: { viewBox: strip.viewBox.join(" ") } });
	for (const layer of strip.layers) svg.append(drawLayer(layer));
	for (const text of strip.texts) svg.append(drawText(text, settings));
	el.append(svg);
	return el;
}

function drawLayer(layer: Layer): SVGElement {
	const filled = layer.stroke === null;
	const el = createSvg("path", { attr: { d: layer.data } });
	if (!filled) el.setAttribute("stroke-width", String(layer.stroke));
	paint(el, layer.paint, filled ? "fill" : "stroke");
	return el;
}

function drawText(text: Text, settings: Settings): SVGElement {
	const el = createSvg("text", {
		attr: { x: text.x, y: text.y, "font-size": text.size, "text-anchor": text.anchor },
	});
	el.textContent = text.text;
	paint(el, text.paint, "fill");
	const style = settings.fields[text.field as FieldKey];
	el.style.fontFamily = fontFamily(style.font);
	el.classList.toggle("oxiguitar-bold", style.bold);
	el.classList.toggle("oxiguitar-italic", style.italic);
	el.classList.toggle("oxiguitar-underline", style.underline);
	return el;
}

/** A role is a class the theme colours; a colour of the score's is itself. */
function paint(el: SVGElement, name: string, how: "fill" | "stroke"): void {
	if (name.startsWith("#")) {
		el.setAttribute("fill", how === "fill" ? name : "none");
		if (how === "stroke") el.setAttribute("stroke", name);
	} else {
		el.classList.add(`oxiguitar-${how}-${name}`);
	}
}

/** The CSS for a font picked in the settings: a role, or a name to quote. */
function fontFamily(font: string): string {
	if (font.startsWith("var(")) return font;
	return font ? `${JSON.stringify(font)}, var(--font-text)` : "var(--font-text)";
}
