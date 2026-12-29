# Requirements

- Obsidian 1.13.1 or later, on Android, iPadOS, iOS, Windows, macOS or Linux.
- On iPads and iPhones, version 16.4 of the system or later.
- Guitar Pro 7 or 8 files (`.gp`), MusicXML files (`.musicxml`, `.xml`, `.mxl`) or ABC files (`.abc`) in your vault, or MusicXML, ABC or alphaTex in your notes.

If you use Obsidian Sync, turn on **Sync all other types** in its settings: `.gp`, MusicXML and `.abc` files are not among those it syncs at first.

## To build it

Node.js 22 or later:

```sh
npm ci
npm run build
```

That writes `main.js` beside `manifest.json` and `styles.css`. `npm test` tries it in Chrome.

The renderer is Rust, and is in `pkg/` already compiled. To change it you need Rust 1.99 with the `wasm32-unknown-unknown` target. `npm run build:wasm` compiles it again, and `pkg/` is committed with the change.
