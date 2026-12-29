import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

// The rules Obsidian's directory reviews plugins with.
export default defineConfig([
  globalIgnores(["target", "pkg", "main.js", "scripts", "tests", "docs", "*.config.mjs", "*.config.ts"]),
  ...obsidianmd.configs.recommended,
  { languageOptions: { parserOptions: { projectService: true } } },
]);
