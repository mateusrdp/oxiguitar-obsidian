// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

// Puts what `npm run build` made into target/pack/, as a release holds it:
//
//   main.js, manifest.json, styles.css   what Obsidian downloads
//   oxiguitar-obsidian-VERSION.zip       the same in a folder, to install by hand
//   SHA256SUMS                           of all four
//
// and, beside the folder, the version's section of the CHANGELOG as notes.md.
//
// Usage: npm run pack [-- VERSION]. With VERSION, fails unless it is the
// manifest's: Obsidian looks for the release whose tag is that number.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const FILES = ["main.js", "manifest.json", "styles.css"];
const OUT = "target/pack";
const FOLDER = "target/oxiguitar";

const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
const [wanted] = process.argv.slice(2);
if (wanted !== undefined && wanted !== version) {
  console.error(`manifest.json says ${version}, not ${wanted}`);
  process.exit(1);
}

for (const folder of [OUT, FOLDER]) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  for (const file of FILES) cpSync(file, `${folder}/${file}`);
}
const zip = `oxiguitar-obsidian-${version}.zip`;
execFileSync("zip", ["-qrX", `pack/${zip}`, "oxiguitar"], { cwd: "target" });

const sums = [...FILES, zip].map((file) => {
  const sum = createHash("sha256").update(readFileSync(`${OUT}/${file}`)).digest("hex");
  return `${sum}  ${file}\n`;
});
writeFileSync(`${OUT}/SHA256SUMS`, sums.join(""));

const changelog = readFileSync("CHANGELOG.md", "utf8");
const section = changelog.split(/^## /m).find((part) => part.startsWith(`[${version}]`));
writeFileSync("target/notes.md", `${section?.split("\n").slice(1).join("\n").trim() ?? ""}\n`);
console.log(`${OUT}: ${[...FILES, zip, "SHA256SUMS"].join(", ")}`);
