# Requirements

- Obsidian 1.13.1 or later, on Android, iPadOS, iOS, Windows, macOS or Linux.
- On iPads and iPhones, version 16.4 of the system or later.
- Guitar Pro 7 or 8 files (`.gp`) in your vault.

If you use Obsidian Sync, turn on **Sync all other types** in its settings: `.gp` files are not among those it syncs at first.

## To build it

Rust 1.99 with the `wasm32-unknown-unknown` target, and Node.js 22 or later:

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run build
```

That writes `main.js` beside `manifest.json` and `styles.css`. `npm test` tries it in Chrome.
