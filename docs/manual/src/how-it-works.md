# Architecture and strategy

OxiGuitar's own Guitar Pro, MusicXML, ABC and alphaTex readers and its engraver, unchanged and at a released version, are compiled to WebAssembly. There is no second implementation to keep in step.

1. **The plugin** (`src/`, TypeScript) finds the file, watches it and the note's width, and holds the settings.
2. **A worker** (`src/worker.ts`) reads and engraves off the window's thread, so a long song never holds up typing or scrolling. It starts with the first tab you open.
3. **The renderer** (`crates/renderer`, Rust) turns the engraved page into SVG paths.
4. **The browser** paints them.

## What keeps it fast on a tablet

- **Few elements.** Everything of one colour in a line of music is one path. A 258-bar song is about 200 elements instead of thousands.
- **Only what is in sight.** Each line of music is a strip the browser skips while it is off the screen. Its size is known, so the note never jumps.
- **No redrawing for a theme.** Colours are CSS variables.
- **No timers.** Obsidian says when a file changes and the browser says when the width does. Changes that come faster than a tab can be drawn become one drawing.

Measured on the largest songs of a private collection, in Chrome slowed down six times to stand for a modest tablet: 0.5 to 0.7 seconds to open a note with one track, about a second with every track, and scrolling without dropped frames.

## Choices

- **Lines are cut around the numbers.** OxiGuitar covers the string lines behind a fret number with a box in the page's colour. In a callout that box would show, so here the lines stop on either side.
- **The text fields are the browser's.** The engraver leaves them their room, and the browser draws them in your font. That is how a title in any script shows.
- **A copy is known by its signature.** OxiGuitar signs what it copies as ABC. The plugin looks for that when you paste, and leaves every other text to Obsidian.
- **In a `musicxml` block, what starts with `<` is music and anything else is a path.** No path starts that way, and all XML does.
- **What a block shows is a line in it** (`src/tag.ts`), not a word beside the language: Obsidian gives a plugin only what is between the fences, and in a printed note there is no way to ask for the rest.
- **MusicXML in a note shows no tuning unless it has a title.** MusicXML can't say whether to show one, and bars pasted from OxiGuitar should be those bars alone.
- **One file to install.** Obsidian installs `main.js`, `manifest.json` and `styles.css` and nothing else, so the module and its fonts are inside `main.js` (2.7 MB, of which MusicXML is 0.75 MB).

## Current limitations

- Guitar Pro 7 and 8, MusicXML and ABC files, and MusicXML, ABC and alphaTex in the note. An `.atex` file in the vault isn't shown.
- A songbook shows its first song. To show another, put it in a file or a block of its own.
- The time signature at the start and the closing bar line at the end are always drawn, on copied bars too.
- An `abc` block without a title doesn't show its tuning, and an `alphatex` block with a title shows it even where the text hides it.
- What MusicXML can't hold, such as palm mutes and vibrato, isn't in bars copied as MusicXML.
- Settings are for every tab, not for one note or one block. Only the notation can be a block's own.
- A field's text in a font much wider than Noto Sans can run into its neighbour.

## Left out on purpose

Editing and playing: OxiGuitar does both.

## Where you can help

Reports from real tablets, above all: which one, which song, and what was slow or looked wrong.
