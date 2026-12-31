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

## Tab, score or both

A block shows the tablature. To see something else, say so in a line of its own, before or after what is in the block:

````markdown
```musicxml
filepath.musicxml
show: both
```
````

`show: tab` is the tablature, `show: score` the standard notation, and `show: both` the two together. It works in every block on this page, with a file or with the music itself:

````markdown
```abc
show: score
K:G
GABc dedB | dedB dedB |
```
````

A block without that line follows **Settings → OxiGuitar → Notation**, which is tablature at first. An instrument without tablature, such as a voice, always shows its score. Other plugins don't know this line: take it out of a block that one of them draws.

## A tune in the note itself

An `abc` block has a tune in it, in [ABC notation](https://abcnotation.com): letters are notes, and `|` ends a bar.

````markdown
```abc
T:The Folded Corner
M:6/8
K:G
|: D | "G"GAB BAG | "D"A2 B AFD | "G"GAB "C"cde | "D"dcA "G"G2 :|
```
````

Paste one from any tune collection, or type your own. The lines at the top are for the title, the meter and the key, and you can leave them out: `GAB cde` alone shows those notes and nothing else. If the tune names no instrument, you get it for a guitar, in the first positions.

The block shows every voice that is written in it. If you paste a whole songbook, you see its first song.

## An ABC file

An `abc` block can also name a file. Its path starts at the folder the note is in:

````markdown
```abc
Tunes/folded corner.abc
```
````

If the file is a songbook, you see its first song. An `oxiguitar` block shows `.abc` files too.

## Everything a tablature can have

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

## Bars and beats from OxiGuitar

You don't have to write the text yourself. In OxiGuitar, with its [ABC plugin](https://mateusrdp.github.io/oxiguitar-abc/), select some bars or just a few beats, right-click the page and pick **Copy as ABC**. In your note, press Ctrl+V (⌘V on a Mac). The plugin puts the text into an `abc` block for you, in a list, a quote or a callout too.

You see what you copied and nothing else. Like any line of music it begins with the clef, the key and the time signature, and it ends with a closing bar line. The tuning and the tempo are in the text too. To show the tempo, delete the line `%%printtempo 0`. Other text, and other ABC, is pasted as always.

ABC holds the notes, the frets and the rhythm, but not bends, slides or palm mutes. When those matter, copy whole bars as MusicXML or alphaTex.

### As MusicXML

With OxiGuitar's [MusicXML plugin](https://mateusrdp.github.io/oxiguitar-musicxml/), select some bars, right-click the page and pick **Copy as MusicXML**. On a tablet with OxiGuitar for Android, it is in the list of the button that copies as text. Then paste between the two lines of a `musicxml` block:

````markdown
```musicxml
(paste here)
```
````

![Three bars pasted into a practice note](images/musicxml.png)

Up to version 1.1 of the MusicXML plugin, what you paste is a whole block already, so paste it on an empty line instead.

You see the bars you copied, of every track you copied, and nothing else. The tuning is in the text, but not shown. You can put any other MusicXML in such a block yourself, too. It shows its title if it has one.

MusicXML has bends and slides, but no place for palm mutes and vibrato: they are missing from the pasted bars, and OxiGuitar says so when you copy.

### As alphaTex

alphaTex keeps all of these, and is much shorter. With OxiGuitar's [alphaTex plugin](https://mateusrdp.github.io/oxiguitar-alphatex/), select some bars, right-click the page and pick **Copy as alphaTex**. Then paste between the two lines of an `alphatex` block:

````markdown
```alphatex
(paste here)
```
````

The tuning, the tempo and the chord shapes are in this text too, but hidden. To show the tuning or the tempo, delete its `hide`.

## With other plugins

Obsidian gives the blocks of one language to one plugin: the first to start. If another plugin already has `musicxml`, `abc` or `alphatex`, this one leaves them to it and goes on showing the rest. To have them here, turn the other one off.

[Tab Flow](https://github.com/LIUBINfighter/Obsidian-Tab-Flow) shows `alphatex` blocks too, and can play and edit them. If Tab Flow doesn't start because this plugin was first, turn off the one you don't want for them.

## What it follows

- **The note's width.** The bars move to fit when you turn the tablet or open a side pane.
- **The theme.** A tab has no background of its own, so it takes on the colour of a callout or a canvas card.
- **The file.** Save the song in OxiGuitar and the tab changes. If the song hasn't synced yet, the block says so and shows it when it arrives.
- **Printing and PDF export.** Tabs are part of the page.

## Bigger music

**Settings → OxiGuitar → Size** makes the music bigger, with fewer bars on a line.

## Older Guitar Pro files

Open an older file (`.gp3`, `.gp4`, `.gp5`, `.gpx`) in OxiGuitar and save it as `.gp`.
