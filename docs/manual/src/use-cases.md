# How to use it

## A Guitar Pro file

Put the `.gp` file in your vault and name it in a code block:

````markdown
```oxiguitar
filepath.gp
```
````

The path starts at the folder the note is in. `Tabs/song.gp` is in a folder beside the note, and `../song.gp` is one folder up. The file has to be in the vault.

A block shows one file, and a note can have as many blocks as you like.

## A MusicXML file

Most notation programs save MusicXML. Name such a file in a `musicxml` block, in the same way:

````markdown
```musicxml
filepath.musicxml
```
````

It can be a `.musicxml` or `.xml` file, or a compressed `.mxl` one. What is in the file decides, not its name. If a guitar's notes come without strings and frets, the plugin works out a fingering, as OxiGuitar does.

## Bars from OxiGuitar

In OxiGuitar, with its [MusicXML plugin](https://mateusrdp.github.io/oxiguitar-musicxml/), select some bars, right-click the page and pick **Copy as MusicXML**. On a tablet with OxiGuitar for Android, it is the button that copies as text. Then paste on an empty line of your note.

![Three bars pasted into a practice note](images/musicxml.png)

What you paste is a whole code block, so there is nothing to type around it:

````markdown
```musicxml
<?xml version="1.0" encoding="UTF-8"?>
...
</score-partwise>
```
````

You see the bars you copied, of every track you copied, and nothing else. Like any line of music they begin with the clef, the key and the time signature, and they end with a closing bar line. The tuning is in the text, but not shown.

You can put any other MusicXML in such a block yourself, too. It shows its title if it has one.

MusicXML has no place for some of what a guitar does: palm mutes and vibrato are missing from the pasted bars. OxiGuitar says so when you copy. alphaTex keeps them, and is much shorter.

## Music in the note itself

An `alphatex` block has the music in it, as text:

````markdown
```alphatex
\title "Warm-up"
\tempo 80
:8 5.6 8.6 5.5{h} 7.5 5.4{h} 7.4 5.3{h} 7.3 |
```
````

`5.6` is fret 5 on string 6, the thickest. `:8` starts eighth notes, `{h}` is a hammer-on and `|` ends the bar. [alphaTab's pages](https://alphatab.net/docs/alphatex/introduction) teach the rest: chords, bends, lyrics, several tracks, drums.

The block shows every track that is written in it. If there is a mistake, it says on which line and in which column.

### Bars copied as alphaTex

You don't have to write the text yourself. In OxiGuitar, with its [alphaTex plugin](https://mateusrdp.github.io/oxiguitar-alphatex/), select some bars, right-click the page and pick **Copy as alphaTex**. In your note, paste between the two lines of an `alphatex` block:

````markdown
```alphatex
(paste here)
```
````

You see the bars you copied and nothing else. The tuning, the tempo and the chord shapes are in the text too, but hidden. To show the tuning or the tempo, delete its `hide`.

## With other plugins

Obsidian gives the blocks of one language to one plugin: the first to start. If another plugin already has `musicxml` or `alphatex`, this one leaves them to it and goes on showing the rest. To have them here, turn the other one off.

[Tab Flow](https://github.com/LIUBINfighter/Obsidian-Tab-Flow) shows `alphatex` blocks too, and can play and edit them. If Tab Flow doesn't start because this plugin was first, turn off the one you don't want for them.

## What it follows

- **The note's width.** The bars move to fit when you turn the tablet or open a side pane.
- **The theme.** A tab has no background of its own, so it takes on the colour of a callout or a canvas card.
- **The file.** Save the song in OxiGuitar and the tab changes. If the song hasn't synced yet, the block says so and shows it when it arrives.
- **Printing and PDF export.** Tabs are part of the page.

## Bigger music

**Settings → OxiGuitar → Size** makes the music bigger, with fewer bars on a line.

## Only Guitar Pro 7 and 8, for now

Open an older file (`.gp3`, `.gp4`, `.gp5`, `.gpx`) in OxiGuitar and save it as `.gp`.
