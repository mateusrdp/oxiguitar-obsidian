# oxiguitar-obsidian

Guitar Pro tabs in your [Obsidian](https://obsidian.md) notes, drawn by [OxiGuitar](https://github.com/mateusrdp/oxiguitar), a free, open-source guitar tablature editor.

````markdown
```oxiguitar
filepath.gp
```
````

![A practice note with a heading, a paragraph and a tab under it, on a dark page](docs/images/note.png)

- The path starts at the folder the note is in.
- Tabs stand among the rest of the note, in lists and callouts too, and follow its width and theme.
- Made for reading on tablets: it draws in the background, and only what is on the screen.
- Tracks, notation, layout, size, colours and every text field are in the settings.
- It reads Guitar Pro 7 and 8 files (`.gp`). It doesn't edit or play them, and never uses the network.

The [manual](https://mateusrdp.github.io/oxiguitar-obsidian/) has the details; its source is in [docs/manual](docs/manual).

## Install

Unzip the newest [release](https://github.com/mateusrdp/oxiguitar-obsidian/releases), put its `oxiguitar` folder in your vault's `.obsidian/plugins/` and turn OxiGuitar on in **Settings → Community plugins**. The manual's [install page](https://mateusrdp.github.io/oxiguitar-obsidian/install.html) has the steps, and a way for tablets.

## Build

Node.js 22 or later:

```sh
npm ci
npm run build
```

That takes the renderer from `pkg/`, where it is already compiled. After a change in `crates/`, or to a crate it uses, compile it again with Rust 1.99 and commit `pkg/` too (CI checks that they match):

```sh
rustup target add wasm32-unknown-unknown
npm run build:wasm
```

## Testing

Every test, with one command (`--corpus DIR` adds your own files):

```sh
python3 scripts/test-all.py
```

## Licence

GPL-3.0-or-later. See LICENSE. The plugin carries two fonts under the SIL Open Font License 1.1: [Bravura](licenses/Bravura-OFL.txt) and [Noto Sans](licenses/NotoSans-OFL.txt).

Contributions are welcome under the same terms; see [CONTRIBUTING.md](CONTRIBUTING.md).

Obsidian is a trademark of Dynalist Inc. and Guitar Pro of Arobas Music. This project is not affiliated with either.
