# Credits

| Project | Authors | What it does here | Licence |
| --- | --- | --- | --- |
| [OxiGuitar](https://github.com/mateusrdp/oxiguitar) and its [Guitar Pro](https://github.com/mateusrdp/oxiguitar-guitarpro), [MusicXML](https://github.com/mateusrdp/oxiguitar-musicxml), [ABC](https://github.com/mateusrdp/oxiguitar-abc) and [alphaTex](https://github.com/mateusrdp/oxiguitar-alphatex) plugins | Mateus Rocha de Paula and the OxiGuitar contributors | Reads and engraves the songs | GPL-3.0-or-later |
| [musicxml](https://github.com/hedgetechllc/musicxml) | Will Hedgecock | Reads MusicXML | MIT |
| [zip](https://github.com/zip-rs/zip2) and [zlib-rs](https://github.com/trifectatechfoundation/zlib-rs) | The zip-rs and zlib-rs contributors | Open compressed MusicXML and Guitar Pro files | MIT, Zlib |
| [Bravura](https://github.com/steinbergmedia/bravura) | Steinberg Media Technologies | The music symbols | OFL-1.1 |
| [Noto Sans](https://github.com/notofonts/latin-greek-cyrillic) | The Noto Project Authors | Fret numbers and the text in the music | OFL-1.1 |
| [skrifa](https://github.com/googlefonts/fontations) | Google Fonts and contributors | Reads the fonts' outlines | MIT OR Apache-2.0 |
| [wasm-bindgen](https://github.com/wasm-bindgen/wasm-bindgen) | The wasm-bindgen developers | Joins the renderer to the plugin | MIT OR Apache-2.0 |
| [serde and serde_json](https://github.com/serde-rs) | David Tolnay, Erick Tryzelaar and contributors | Settings and drawings between the two | MIT OR Apache-2.0 |
| [Obsidian's API](https://github.com/obsidianmd/obsidian-api) | Dynalist Inc. | What the plugin plugs into | MIT |

Tools: [esbuild](https://esbuild.github.io), [TypeScript](https://www.typescriptlang.org), [Binaryen](https://github.com/WebAssembly/binaryen), [Playwright](https://playwright.dev), [ESLint](https://eslint.org) with [Obsidian's rules](https://github.com/obsidianmd/eslint-plugin), [resvg](https://github.com/linebender/resvg), [mdBook](https://github.com/rust-lang/mdBook) and [cargo-deny](https://github.com/EmbarkStudios/cargo-deny).

## Where the ideas come from

| Project | Authors | What we owe them | Licence |
| --- | --- | --- | --- |
| [Tab Flow](https://github.com/LIUBINfighter/Obsidian-Tab-Flow) | Jay Bridge (LIUBINfighter) | `alphatex` code blocks in the middle of a note | MPL-2.0 |
| [alphaTab](https://github.com/CoderLine/alphaTab) | Daniel Kuschny (CoderLine) and contributors | The alphaTex language, and the library Tab Flow is inspired by and built on | MPL-2.0 |
| [ABC notation](https://abcnotation.com) | Chris Walshaw and the ABC community | The language of `abc` blocks | |

No code of theirs is here. The ABC reader follows the language's standard. The alphaTex reader is OxiGuitar's own, and follows alphaTab's documentation and what its reader does.

The [Verovio Music Renderer](https://github.com/kpaede/Verovio-Music-Renderer) by Kornelius Paede gave the idea: it does the same for MEI, MusicXML and ABC. No code from it is here.
