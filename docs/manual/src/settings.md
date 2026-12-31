# Settings

They are in **Settings → OxiGuitar** and apply to every tab, at once. One block can have a notation of its own: see [Tab, score or both](use-cases.md#tab-score-or-both).

![The plugin's settings in Obsidian: tracks, notation, size, layout, bar numbers and colours](images/settings.png)

| Setting | Choices |
| --- | --- |
| Tracks | The first with tablature, all with tablature, or all |
| Notation | Tablature, tablature and standard, or standard |
| Size | 50% to 250% of the printed size |
| Dynamics | Shown or not |
| Hammer-ons and pull-offs | Told apart with H and P, or not |
| Layout | Vertical (fills the note), Horizontal (one long line you scroll), Page, Parchment (one long page) |
| Paper | A4 or Letter, for Page and Parchment |
| Bar numbers | Every bar, the first of each line, or none |
| 4/4 and 2/2 as symbols | On the staff and on the tablature, each on its own |
| Colours | Follow Obsidian, a light page or a dark page |
| Header | The text fields, the tuning and the chord diagrams, or none of them |

Each text field (title, subtitle, artist, album, music, words, transcriber, notices, instructions, section names, copyright) can be shown or hidden, and has its own font, size, bold, italic, underline, alignment and colour.

## Fonts

A field can use the fonts you picked in Obsidian's Appearance settings, any font that Obsidian, your theme or a CSS snippet has loaded, or another font by name. A font named that way shows only on the devices that have it; the others use Obsidian's text font.

The numbers on the strings, the tuning, chord names and lyrics always use Noto Sans, because the music is spaced around them.

## Left out

OxiGuitar's Design Mode, the greyed-out voices and the marks on bars that don't add up are for editing, so they aren't here.

## Colours in a CSS snippet

```css
.oxiguitar {
  --oxiguitar-ink: #204060;
  --oxiguitar-muted: #8090a0;
}
```
