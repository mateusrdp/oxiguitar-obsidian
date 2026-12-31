# Features and their tests

Every feature of this repository and the tests that check it.
`python3 scripts/test-all.py` runs them and checks that every row names a
test that exists. A new feature or plugin comes with its tests and a row
here, in the same pull request. How the Tests column is written, and what
goes into `tests/suite.json`, is on the Testing page of OxiGuitar's manual
(docs/manual/src/testing.md in the OxiGuitar repository).

The `browser` stage runs the built plugin inside a note with headings, paragraphs, a list, a callout, a quote, a table and an ordinary code block, on tablets of 10.1 and 13 inches (upright and turned) and a phone.

| Feature | What it does | Tests |
| --- | --- | --- |
| Looks as in OxiGuitar | Every reference song in every layout, compared pixel by pixel with OxiGuitar's own picture. | `every_layout_looks_as_in_oxiguitar`, `every_shape_runs_the_same_way`, `a_reversed_curve_is_the_same_curve` |
| Your files | Every `.gp` and MusicXML file of the corpus, compared the same way. | `every_corpus_file_looks_as_in_oxiguitar` |
| Stands among a note's other text | In a list, a callout or a quote, as wide as its room; what stands around it keeps its place and looks; several tabs share one worker. | `stage:browser` |
| No background of its own | The string lines are cut around the numbers, so a callout's colour shows through. | `a_tab_has_no_background`, `stage:browser` |
| Finds the file | Relative to the note, up folders too, never outside the vault; says what is wrong in words. | `stage:browser` |
| MusicXML files | A `musicxml` code block names one, relative to the note, compressed or not; it is drawn and followed as a `.gp` file is. | `musicxml_looks_as_in_oxiguitar`, `what_is_not_musicxml_is_refused_in_words`, `stage:browser` |
| MusicXML in the note | The same block holds the music itself, with every track that is in it, in the note's own encoding. | `musicxml_looks_as_in_oxiguitar`, `musicxml_in_the_note_is_the_note_s_text`, `stage:browser` |
| Notes without frets | Get a string and a fret, as in OxiGuitar. | `musicxml_without_frets_is_fingered` |
| Guitars from MuseScore | Are in the octave guitarists read them in. | `a_guitar_from_musescore_is_in_its_octave` |
| Bars pasted from OxiGuitar | Pasted into a `musicxml` block, what "Copy as MusicXML" copied is those bars and nothing else, whatever the settings. | `bars_copied_as_musicxml_are_shown_alone`, `stage:browser` |
| alphaTex in the note | An `alphatex` code block is drawn as a file is, with every track that is written in it; a mistake has its line and column. | `alphatex_looks_as_in_oxiguitar`, `a_mistake_in_alphatex_has_its_place`, `stage:browser` |
| ABC in the note | An `abc` code block with a tune in it is drawn as OxiGuitar opens it, with every voice and with its frets; notes without a title or a tempo show neither. | `abc_looks_as_in_oxiguitar`, `an_abc_file_follows_the_track_settings_and_a_note_does_not`, `stage:browser` |
| ABC files | An `abc` or `oxiguitar` block names an `.abc` file relative to the note, and follows it as it does a `.gp` file. A songbook shows its first song. | `abc_looks_as_in_oxiguitar`, `an_abc_file_follows_the_track_settings_and_a_note_does_not`, `stage:browser` |
| Pasting from OxiGuitar | What OxiGuitar copied as ABC becomes an `abc` block of its own when it is pasted, in lists, quotes and callouts too; inside a code block, and any other text, it is pasted as always. | `stage:browser` |
| Bars and beats copied as ABC | They are those bars or beats and nothing else, whatever the settings: no header, tuning, tempo or bar numbers. | `copied_abc_is_shown_alone`, `stage:browser` |
| Bars copied as alphaTex | Pasted into an `alphatex` block they are those bars and nothing else, whatever the settings: no header, tuning, chord diagrams, tempo or bar numbers. | `copied_bars_are_shown_alone`, `stage:browser` |
| Beside other plugins | Where another plugin has the `musicxml`, `alphatex` or `abc` blocks already, it keeps them and all others still show. | `stage:browser` |
| Follows the file | Shows a song when it arrives, changes or goes, and leaves the other tabs alone. | `stage:browser` |
| In a window of its own | A tab moved to a pop-out window goes on following its width there; the settings list the fonts of the notes' window. | `stage:browser` |
| Follows the width and the theme | New bars to a line without reading the file again; new colours without drawing again. | `layouts_fit_the_note`, `stage:browser` |
| Quick on tablets | A few paths for a line of music, short path data, nothing drawn off the screen. | `a_strip_is_a_few_paths`, `path_data_is_relative`, `numbers_are_short_and_exact`, `stage:browser` |
| Tracks and notation | The first track with tablature, all of them, or every track; a song without tablature still shows. | `tracks_and_notation_follow_the_settings`, `a_song_without_tablature_still_shows` |
| Tab, score or both, for one block | A line `show: tab`, `show: score` or `show: both` at the start or the end of any block goes before the setting; anything else after `show:` is answered in words. | `stage:browser` |
| Text fields | Each in the font, size, style, alignment and colour picked, in any script; hidden ones take no room. | `the_browser_draws_the_score_s_own_text`, `hidden_fields_and_header_are_not_drawn`, `every_field_is_known_by_its_font`, `colours_are_six_hex_digits`, `stage:browser` |
| Settings | Every one is in the settings tab, changes the open tabs and is kept; damaged ones fall back to the default. | `the_plugin_s_default_settings_are_understood`, `stage:browser` |
| Printing | A printed note has its tabs. | `stage:browser` |
| Damaged files | A sentence, never a crash. | `what_is_not_a_guitar_pro_file_is_refused_in_words` |
| Releases | The three files Obsidian downloads, the same as a zip, and their checksums, for the manifest's version only. | `stage:pack` |
| Builds without Rust | From the compiled renderer in `pkg/`, which is byte for byte what the Rust source builds. | `stage:renderer`, `stage:plugin build` |
| Obsidian's own rules | The checks its directory reviews plugins with. | `stage:plugin lint` |
