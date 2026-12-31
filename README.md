# oxiguitar-obsidian

Guitar Pro tabs, MusicXML, ABC tunes and alphaTex in your [Obsidian](https://obsidian.md) notes, drawn by [OxiGuitar](https://github.com/mateusrdp/oxiguitar), a free, open-source guitar tablature editor.

````markdown
```oxiguitar
filepath.gp
```
````

![A practice note with a heading, a paragraph and a tab under it, on a dark page](docs/images/note.png)

Or paste bars straight from OxiGuitar. Select them, pick **Copy as MusicXML** (with its [MusicXML plugin](https://github.com/mateusrdp/oxiguitar-musicxml)), and paste them into a `musicxml` block. The note shows those bars and nothing else:

![A practice note with three bars pasted from OxiGuitar, on a dark page](docs/images/musicxml.png)

A `musicxml` block also names a file, compressed or not:

````markdown
```musicxml
filepath.mxl
```
````

Or write a tune in the note itself, in [ABC](https://abcnotation.com), or name an `.abc` file:

````markdown
```abc
T:The Folded Corner
M:6/8
K:G
|: D | "G"GAB BAG | "D"A2 B AFD | "G"GAB "C"cde | "D"dcA "G"G2 :|
```

```abc
Tunes/folded corner.abc
```
````

![A note with a tune written as ABC and drawn as a tab, and four notes of it in a list below](docs/images/abc.png)

For everything a tablature can have, there is [alphaTex](https://alphatab.net/docs/alphatex/introduction):

````markdown
```alphatex
\title "Warm-up"
\tempo 80
:8 5.6 8.6 5.5{h} 7.5 5.4{h} 7.4 5.3{h} 7.3 |
```
````

![A practice note with a warm-up written as alphaTex and drawn as a tab](docs/images/alphatex.png)

- **Copy as ABC** in OxiGuitar (with its [ABC plugin](https://github.com/mateusrdp/oxiguitar-abc)) copies the bars or beats you selected. Press Ctrl+V in a note, and it shows them and nothing else.
- **Copy as alphaTex** in OxiGuitar (with its [alphaTex plugin](https://github.com/mateusrdp/oxiguitar-alphatex)) copies the bars you selected. Paste them into an `alphatex` block, and the note shows those bars and nothing else.
- The path of a file starts at the folder the note is in.
- Tabs stand among the rest of the note, in lists and callouts too, and follow its width and theme.
- Made for reading on tablets: it draws in the background, and only what is on the screen.
- A block shows its tab. Add a line `show: score` or `show: both` for standard notation.
- Tracks, notation, layout, size, colours and every text field are in the settings.
- It reads Guitar Pro 7 and 8 files (`.gp`), MusicXML (`.musicxml`, `.xml`, `.mxl`), ABC and alphaTex. It doesn't edit or play them, and never uses the network.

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

## Credits

alphaTex blocks in notes are [Tab Flow](https://github.com/LIUBINfighter/Obsidian-Tab-Flow)'s idea, an Obsidian plugin by Jay Bridge (LIUBINfighter) that also plays and edits them. Tab Flow is built on and inspired by [alphaTab](https://github.com/CoderLine/alphaTab) by Daniel Kuschny (CoderLine) and contributors, who made the alphaTex language. Both are under the MPL-2.0; no code of theirs is here. Thank you to both. The manual's [Credits](https://mateusrdp.github.io/oxiguitar-obsidian/credits.html) page has the full list.

[ABC notation](https://abcnotation.com) is Chris Walshaw's.

## Licence

GPL-3.0-or-later. See LICENSE. The plugin carries two fonts under the SIL Open Font License 1.1: [Bravura](licenses/Bravura-OFL.txt) and [Noto Sans](licenses/NotoSans-OFL.txt).

Contributions are welcome under the same terms; see [CONTRIBUTING.md](CONTRIBUTING.md).

Obsidian is a trademark of Dynalist Inc. and Guitar Pro of Arobas Music. This project is not affiliated with either.
