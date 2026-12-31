// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

//! The whole renderer on real files: its SVG against the picture
//! OxiGuitar's own renderer draws of the same engraving.

use std::fmt::Write as _;
use std::path::{Path, PathBuf};

use oxiguitar_abc::Part;
use oxiguitar_display::Theme;
use oxiguitar_layout::{BarNumbers, PageField};
use oxiguitar_model::NotePlace;
use oxiguitar_render::{Raster, View};
use resvg::{tiny_skia, usvg};

use super::*;

#[path = "../../../tests/support/corpus.rs"]
mod corpus;

const WIDTH: f32 = 800.0;

fn repository() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn song(path: &Path) -> Song {
    Song::read(&std::fs::read(path).unwrap()).unwrap()
}

fn test_song() -> Song {
    song(&repository().join("fixtures/oxiguitar-test-song.gp"))
}

fn references() -> Vec<PathBuf> {
    let files = corpus::files(&repository().join("fixtures/reference"));
    assert!(files.len() >= 50);
    files
}

/// Everything shown, in the engraver's own styles.
fn settings(layout: LayoutChoice, tracks: Tracks) -> Settings {
    let defaults = oxiguitar_layout::PageText::default();
    Settings {
        layout,
        paper: PaperChoice::A4,
        zoom: 1.0,
        tracks,
        notation: NotationChoice::Both,
        header: true,
        dynamics: true,
        bar_numbers: BarNumbersChoice::All,
        time_symbols_staff: true,
        time_symbols_tab: false,
        hammer_pull_letters: true,
        fields: PageField::ALL
            .into_iter()
            .map(|f| {
                let style = defaults.get(f);
                let field = Field {
                    shown: true,
                    size: style.size,
                    align: match style.align {
                        oxiguitar_layout::Align::Left => AlignChoice::Left,
                        oxiguitar_layout::Align::Centre => AlignChoice::Centre,
                        oxiguitar_layout::Align::Right => AlignChoice::Right,
                    },
                    colour: None,
                };
                (f.key().to_owned(), field)
            })
            .collect(),
    }
}

/// The same without the text the browser draws, which no picture here has.
fn without_fields(mut settings: Settings) -> Settings {
    for field in settings.fields.values_mut() {
        field.shown = false;
    }
    settings
}

fn css(paint: &str) -> String {
    let c = match paint {
        "ink" => Theme::LIGHT.ink,
        "page" => Theme::LIGHT.page,
        "accent" => Theme::LIGHT.accent,
        "muted" => Theme::LIGHT.muted,
        "warning" => Theme::LIGHT.warning,
        custom => return custom.to_owned(),
    };
    format!("#{:02x}{:02x}{:02x}{:02x}", c.r, c.g, c.b, c.a)
}

/// The strip as the plugin's `src/draw.ts` builds it.
fn svg(strip: &Strip) -> String {
    let [x, y, w, h] = strip.view_box;
    let mut out = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{}" height="{}" viewBox="{x} {y} {w} {h}">"#,
        strip.width, strip.height,
    );
    for layer in &strip.layers {
        let paint = css(&layer.paint);
        let _ = match layer.stroke {
            None => write!(out, r#"<path fill="{paint}" d="{}"/>"#, layer.data),
            Some(width) => write!(
                out,
                r#"<path fill="none" stroke="{paint}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" d="{}"/>"#,
                layer.data
            ),
        };
    }
    out + "</svg>"
}

/// Compares our picture of each strip with OxiGuitar's, at two device
/// pixels a CSS pixel: the largest share of a strip's pixels that differ by
/// more than antialiasing does.
fn difference(engraver: &mut Engraver, song: &Song, settings: &Settings) -> Result<f64, String> {
    let (options, scale) = settings.options(song, WIDTH);
    let engraved =
        oxiguitar_layout::engrave(song.score(), &engraver.fonts, &engraver.metadata, &options);
    let tab = engraver.engrave(song, settings, WIDTH);
    if tab.sheets.len() != engraved.pages.len() {
        return Err("a page is missing".to_owned());
    }
    let mut raster = Raster::new();
    let mut worst: f64 = 0.0;
    for (sheet, page) in tab.sheets.iter().zip(&engraved.pages) {
        for strip in &sheet.strips {
            let tree = usvg::Tree::from_str(
                &svg(strip),
                &usvg::Options::default(),
                &usvg::Resolvers::default(),
            )
            .map_err(|e| e.to_string())?;
            let (width, height) = (strip.width as u32 * 2, strip.height as u32 * 2);
            let mut ours = tiny_skia::Pixmap::new(width, height).ok_or("an empty strip")?;
            ours.fill(tiny_skia::Color::WHITE);
            resvg::render(
                &tree,
                tiny_skia::Transform::from_scale(2.0, 2.0),
                &mut ours.as_mut(),
            );
            let view = View {
                scale: scale * 2.0,
                x: strip.view_box[0],
                y: strip.view_box[1],
                width,
                height,
            };
            let theirs = raster
                .render(page, &engraver.fonts, &Theme::LIGHT, &view)
                .ok_or("an empty view")?;
            let differing = ours
                .data()
                .as_chunks::<4>()
                .0
                .iter()
                .zip(theirs.data().as_chunks::<4>().0)
                .filter(|(a, b)| a.iter().zip(*b).any(|(a, b)| a.abs_diff(*b) > 96))
                .count();
            worst = worst.max(differing as f64 / f64::from(width * height));
        }
    }
    Ok(worst)
}

const LAYOUTS: [LayoutChoice; 4] = [
    LayoutChoice::Vertical,
    LayoutChoice::Horizontal,
    LayoutChoice::Page,
    LayoutChoice::Parchment,
];

/// Two rasterisers disagree on the edges of a few glyphs; a missing glyph
/// or a hole where shapes overlap is many times this.
const SAME_PICTURE: f64 = 0.0005;

#[test]
fn every_layout_looks_as_in_oxiguitar() {
    let mut engraver = Engraver::new().unwrap();
    let mut wrong = Vec::new();
    for file in references() {
        let song = song(&file);
        for layout in LAYOUTS {
            let settings = without_fields(settings(layout, Tracks::All));
            let share = difference(&mut engraver, &song, &settings).unwrap();
            if share >= SAME_PICTURE {
                wrong.push(format!("{} in {layout:?}: {share}", file.display()));
            }
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

#[test]
fn every_corpus_file_looks_as_in_oxiguitar() {
    let corpus = repository().join("corpus/files");
    corpus::check("renderer", &corpus, |path, data| {
        let extension = path.extension().unwrap_or_default().to_ascii_lowercase();
        let song = match extension.to_str() {
            Some("gp") => Song::read(data)?,
            Some("musicxml" | "mxl") => Song::read_musicxml(data)?,
            _ => return Ok(corpus::Outcome::NotTaken),
        };
        let mut engraver = Engraver::new()?;
        for layout in LAYOUTS {
            let settings = without_fields(settings(layout, Tracks::AllTab));
            let share = difference(&mut engraver, &song, &settings)?;
            if share >= SAME_PICTURE {
                return Err(format!("{layout:?} differs in {share} of a strip"));
            }
        }
        Ok(corpus::Outcome::Passed)
    });
}

fn texts(tab: &Tab) -> Vec<&Text> {
    let strips = tab.sheets.iter().flat_map(|s| &s.strips);
    strips.flat_map(|s| &s.texts).collect()
}

/// A few paths a strip, however many notes it holds: the reason a long song
/// scrolls well.
#[test]
fn a_strip_is_a_few_paths() {
    let mut engraver = Engraver::new().unwrap();
    for file in references() {
        let settings = settings(LayoutChoice::Vertical, Tracks::All);
        let tab = engraver.engrave(&song(&file), &settings, WIDTH);
        for strip in tab.sheets.iter().flat_map(|s| &s.strips) {
            let layers = strip.layers.len();
            assert!(layers <= 40, "{}: {layers}", file.display());
        }
    }
}

/// A tab in a callout or a list shows what is behind it: no fret number
/// brings a box of the page's colour along.
#[test]
fn a_tab_has_no_background() {
    let mut engraver = Engraver::new().unwrap();
    for file in references() {
        for layout in LAYOUTS {
            let tab = engraver.engrave(&song(&file), &settings(layout, Tracks::All), WIDTH);
            for layer in tab
                .sheets
                .iter()
                .flat_map(|s| &s.strips)
                .flat_map(|s| &s.layers)
            {
                assert_ne!(layer.paint, "page", "{}: {}", file.display(), layer.data);
            }
        }
    }
}

#[test]
fn the_browser_draws_the_score_s_own_text() {
    let mut song = test_song();
    song.score.info.title = "Prelude in F\u{266f} minor".to_owned();
    song.score.info.artist = "\u{7434}".to_owned();
    song.score.info.words = "Ann".to_owned();
    song.score.info.music = "Ben".to_owned();
    let mut settings = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    let field = settings.fields.get_mut("title").unwrap();
    field.size = 30.0;
    field.colour = Some("#ff8c00".to_owned());
    let tab = Engraver::new().unwrap().engrave(&song, &settings, WIDTH);
    let all = texts(&tab);
    let one = |field: &str| all.iter().find(|t| t.field == field).unwrap();

    // One text although the engraver's font lacks the sharp sign, centred
    // on the page whatever font draws it.
    let title = one("title");
    assert_eq!(title.text, "Prelude in F\u{266f} minor");
    assert_eq!((title.size, title.anchor), (30.0, "middle"));
    assert!((title.x - WIDTH * 0.75 / 2.0).abs() < 0.1, "{}", title.x);
    assert_eq!(title.paint, "#ff8c00ff");
    // A script the engraver's font lacks is left to the browser's.
    assert_eq!(one("artist").text, "\u{7434}");
    assert_eq!(one("artist").paint, "ink");
    // Right-aligned text is held at its right end.
    assert_eq!(one("words").anchor, "end");
    assert_eq!(one("words").text, "Words by Ann");
    assert_eq!(one("music").x, one("words").x);
    assert_eq!(
        tab.label, "Prelude in F\u{266f} minor, \u{7434}",
        "what a screen reader says"
    );
}

#[test]
fn hidden_fields_and_header_are_not_drawn() {
    let mut engraver = Engraver::new().unwrap();
    let mut shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    shown.fields.get_mut("title").unwrap().shown = false;
    let tab = engraver.engrave(&test_song(), &shown, WIDTH);
    assert!(texts(&tab).iter().all(|t| t.field != "title"));
    assert!(texts(&tab).iter().any(|t| t.field == "artist"));
    shown.header = false;
    let tab = engraver.engrave(&test_song(), &shown, WIDTH);
    assert!(texts(&tab).iter().all(|t| t.field != "artist"));
}

#[test]
fn tracks_and_notation_follow_the_settings() {
    let song = song(&repository().join("fixtures/reference/eight-tracks.gp"));
    let options = |tracks, notation| {
        let mut settings = settings(LayoutChoice::Vertical, tracks);
        settings.notation = notation;
        settings.options(&song, WIDTH).0
    };
    let tabbed: Vec<usize> = (0..song.score().tracks.len())
        .filter(|i| oxiguitar_layout::default_notation(&song.score().tracks[*i]).tablature)
        .collect();
    assert_eq!(
        options(Tracks::FirstTab, NotationChoice::Tab).tracks,
        tabbed[..1]
    );
    assert_eq!(options(Tracks::AllTab, NotationChoice::Tab).tracks, tabbed);
    let all = options(Tracks::All, NotationChoice::Tab);
    assert_eq!(all.tracks.len(), song.score().tracks.len());
    // Every shown track shows something, tablature where it has any.
    for (track, notation) in &all.notation {
        assert_eq!(notation.tablature, tabbed.contains(track));
        assert_ne!(notation.standard, notation.tablature);
    }
    let both = options(Tracks::FirstTab, NotationChoice::Both).notation[&tabbed[0]];
    assert!(both.standard && both.tablature);
    let standard = options(Tracks::FirstTab, NotationChoice::Standard).notation[&tabbed[0]];
    assert!(standard.standard && !standard.tablature);
}

#[test]
fn a_song_without_tablature_still_shows() {
    let song = song(&repository().join("fixtures/reference/piano-grand-staff.gp"));
    let settings = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    assert_eq!(settings.options(&song, WIDTH).0.tracks, [0]);
}

#[test]
fn layouts_fit_the_note() {
    let mut engraver = Engraver::new().unwrap();
    let song = test_song();
    for width in [320.0, 700.0, 1024.0] {
        for layout in [
            LayoutChoice::Vertical,
            LayoutChoice::Page,
            LayoutChoice::Parchment,
        ] {
            let settings = settings(layout, Tracks::FirstTab);
            for sheet in engraver.engrave(&song, &settings, width).sheets {
                assert!(sheet.width <= width + 1.0, "{layout:?} at {width}");
            }
        }
        // Zoomed in, the Vertical layout has fewer bars a line, not wider lines.
        let mut settings = settings(LayoutChoice::Vertical, Tracks::FirstTab);
        let height = engraver.engrave(&song, &settings, width).sheets[0].height;
        settings.zoom = 1.5;
        let zoomed = &engraver.engrave(&song, &settings, width).sheets[0];
        assert!(zoomed.height > height && zoomed.width <= width + 1.0);
    }
}

#[test]
fn what_is_not_a_guitar_pro_file_is_refused_in_words() {
    assert_eq!(
        Song::read(b"not a song").unwrap_err(),
        "not a file format OxiGuitar knows"
    );
    let whole = std::fs::read(repository().join("fixtures/oxiguitar-test-song.gp")).unwrap();
    for end in (0..whole.len()).step_by(97) {
        assert!(!Song::read(&whole[..end]).unwrap_err().is_empty());
    }
}

#[test]
fn alphatex_looks_as_in_oxiguitar() {
    let text = std::fs::read_to_string(repository().join("fixtures/warm-up.atex")).unwrap();
    let song = Song::read_alphatex(&text).unwrap();
    assert_eq!(song.score().master_bars.len(), 3);
    let mut engraver = Engraver::new().unwrap();
    for layout in LAYOUTS {
        let settings = without_fields(settings(layout, Tracks::All));
        let share = difference(&mut engraver, &song, &settings).unwrap();
        assert!(share < SAME_PICTURE, "{layout:?}: {share}");
    }
    // Its header is the note's as well as a file's.
    let shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    assert_eq!(engraver.engrave(&song, &shown, WIDTH).label, "Warm-up");
}

/// OxiGuitar's "Copy as alphaTex" pasted into a note: the copied bars of every
/// copied track, with the settings at their fullest, and nothing around them.
#[test]
fn copied_bars_are_shown_alone() {
    let mut engraver = Engraver::new().unwrap();
    let shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    for (name, bars) in [
        ("oxiguitar-test-song", 1..=2),
        ("reference/eight-tracks", 1..=1),
        ("reference/chord-names", 0..=0),
        ("reference/drop-d-and-capo", 0..=0),
        ("reference/page-breaks", 4..=20),
    ] {
        let whole = song(&repository().join(format!("fixtures/{name}.gp")));
        let text = oxiguitar_alphatex::copy(whole.score(), 0..=usize::MAX, bars.clone()).text;
        let copy = Song::read_alphatex(&text).unwrap();
        let (options, _) = shown.options(&copy, WIDTH);
        assert!(!options.header, "{name}: no title, tuning or chord diagram");
        assert_eq!(options.bar_numbers, BarNumbers::None, "{name}");
        let tracks = whole.score().tracks.len();
        assert_eq!(options.tracks, (0..tracks).collect::<Vec<_>>(), "{name}");
        // Bars that begin with no tempo of their own don't get one.
        let marked = *bars.start() == 0
            || !whole.score().master_bars[*bars.start()]
                .tempo_changes
                .is_empty();
        assert_eq!(copy.score().initial_tempo > 0.0, marked, "{name}");

        // The same picture as those bars cut out of the song, drawn without
        // any of that by OxiGuitar.
        let mut cut = oxiguitar_alphatex::excerpt(whole.score(), 0..=usize::MAX, bars);
        cut.initial_tempo = copy.score().initial_tempo;
        let engrave = |score: &Score| {
            oxiguitar_layout::engrave(score, &engraver.fonts, &engraver.metadata, &options)
        };
        assert_eq!(engrave(&cut).pages, engrave(copy.score()).pages, "{name}");
        let share = difference(&mut engraver, &copy, &shown).unwrap();
        assert!(share < SAME_PICTURE, "{name}: {share}");
    }
}

/// A file, compressed and not, and the same text in the note.
#[test]
fn musicxml_looks_as_in_oxiguitar() {
    let read = |name| std::fs::read(repository().join("fixtures").join(name)).unwrap();
    let plain = read("three-parts.musicxml");
    let song = Song::read_musicxml(&plain).unwrap();
    let compressed = Song::read_musicxml(&read("three-parts.mxl")).unwrap();
    assert_eq!(song.score(), compressed.score());
    let in_note = Song::read_musicxml_text(std::str::from_utf8(&plain).unwrap()).unwrap();
    assert_eq!(song.score(), in_note.score());

    let mut engraver = Engraver::new().unwrap();
    for layout in LAYOUTS {
        let settings = without_fields(settings(layout, Tracks::All));
        let share = difference(&mut engraver, &song, &settings).unwrap();
        assert!(share < SAME_PICTURE, "{layout:?}: {share}");
    }
    // Of a file the settings pick the tracks; in the note all are meant.
    let shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    assert_eq!(shown.options(&song, WIDTH).0.tracks, [0]);
    assert_eq!(shown.options(&in_note, WIDTH).0.tracks, [0, 1, 2]);
    // With a title there is a header, in the note as in a file.
    for song in [&song, &in_note] {
        assert_eq!(
            engraver.engrave(song, &shown, WIDTH).label,
            "OxiGuitar Test Song"
        );
        assert!(shown.options(song, WIDTH).0.header);
    }
}

/// OxiGuitar's "Copy as MusicXML", as it comes out of the code block it is
/// pasted as: the copied bars of every copied track, with the settings at their
/// fullest, and nothing around them.
#[test]
fn bars_copied_as_musicxml_are_shown_alone() {
    let mut engraver = Engraver::new().unwrap();
    let shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    for (name, bars) in [
        ("oxiguitar-test-song", 1..=2),
        ("reference/eight-tracks", 1..=1),
        ("reference/chord-names", 0..=0),
        ("reference/drop-d-and-capo", 0..=0),
        ("reference/page-breaks", 4..=20),
    ] {
        let whole = song(&repository().join(format!("fixtures/{name}.gp")));
        let copied = oxiguitar_musicxml_plugin::Bars {
            tracks: 0..=usize::MAX,
            bars: bars.clone(),
        };
        let text = copied.document(whole.score()).unwrap().text;
        let copy = Song::read_musicxml_text(&text).unwrap();
        let (options, _) = shown.options(&copy, WIDTH);
        assert!(!options.header, "{name}: no title, tuning or chord diagram");
        assert_eq!(options.bar_numbers, BarNumbers::None, "{name}");
        let tracks = whole.score().tracks.len();
        assert_eq!(options.tracks, (0..tracks).collect::<Vec<_>>(), "{name}");
        // Bars that begin with no tempo of their own don't get one.
        let marked = *bars.start() == 0
            || !whole.score().master_bars[*bars.start()]
                .tempo_changes
                .is_empty();
        assert_eq!(copy.score().initial_tempo > 0.0, marked, "{name}");
        // The song's strings and frets, wherever it shows them.
        let there = oxiguitar_alphatex::excerpt(whole.score(), 0..=usize::MAX, bars);
        assert_eq!(places(copy.score()), places(&there), "{name}");
        let share = difference(&mut engraver, &copy, &shown).unwrap();
        assert!(share < SAME_PICTURE, "{name}: {share}");
        let tab = engraver.engrave(&copy, &shown, WIDTH);
        assert!(texts(&tab).is_empty() && tab.label.is_empty(), "{name}");
    }
}

/// Where the notes of a score's tablatures are.
fn places(score: &Score) -> Vec<oxiguitar_model::NotePlace> {
    let staves = score.tracks.iter().flat_map(|t| &t.staves);
    let tabs = staves.filter(|s| s.show_tablature);
    let voices = tabs.flat_map(|s| &s.bars).flat_map(|b| &b.voices);
    let beats = voices.flat_map(|v| &v.beats);
    beats.flat_map(|b| &b.notes).map(|n| n.place).collect()
}

/// MuseScore says that such a guitar sounds an octave above what is written.
/// The D it writes is the second string's third fret, or the same note on
/// another string.
#[test]
fn a_guitar_from_musescore_is_in_its_octave() {
    let part = r#"<score-partwise version="4.0">
        <part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list>
        <part id="P1"><measure number="1">
            <attributes><divisions>1</divisions>
                <clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>
                <transpose><chromatic>0</chromatic><octave-change>1</octave-change></transpose>
            </attributes>
            <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
        </measure></part></score-partwise>"#;
    let song = Song::read_musicxml_text(part).unwrap();
    let staff = &song.score().tracks[0].staves[0];
    let places = places(song.score());
    let [oxiguitar_model::NotePlace::Fretted { string, fret }] = places[..] else {
        panic!("{places:?}");
    };
    assert_eq!(staff.pitch_of(string, fret).unwrap().0, 62);
}

/// Most programs write a guitar's notes and no frets.
#[test]
fn musicxml_without_frets_is_fingered() {
    let part = r#"<score-partwise version="4.0">
        <part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list>
        <part id="P1"><measure number="1">
            <attributes><divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time></attributes>
            <note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
        </measure></part></score-partwise>"#;
    let song = Song::read_musicxml_text(part).unwrap();
    let fretted =
        |p: &oxiguitar_model::NotePlace| matches!(p, oxiguitar_model::NotePlace::Fretted { .. });
    let places = places(song.score());
    assert!(places.len() == 1 && places.iter().all(fretted));
}

/// The first line of a file may name an encoding, which its text in a note no
/// longer has.
#[test]
fn musicxml_in_the_note_is_the_note_s_text() {
    let file = std::fs::read_to_string(repository().join("fixtures/three-parts.musicxml")).unwrap();
    let text = file
        .replace("UTF-8", "ISO-8859-1")
        .replace("OxiGuitar Test Song", "\u{c1}guas de mar\u{e7}o");
    let song = Song::read_musicxml_text(&text).unwrap();
    assert_eq!(song.score().info.title, "\u{c1}guas de mar\u{e7}o");
}

#[test]
fn what_is_not_musicxml_is_refused_in_words() {
    for wrong in ["<html></html>", "<score-partwise>", "<"] {
        assert!(!Song::read_musicxml_text(wrong).unwrap_err().is_empty());
    }
    let whole = std::fs::read(repository().join("fixtures/three-parts.mxl")).unwrap();
    for end in 0..whole.len() {
        assert!(!Song::read_musicxml(&whole[..end]).unwrap_err().is_empty());
    }
}

#[test]
fn a_mistake_in_alphatex_has_its_place() {
    let error = Song::read_alphatex(":8 3.3 5.3 |\n7.3{zz}").unwrap_err();
    assert!(error.starts_with("line 2, column 5: "), "{error}");
}

fn tunes() -> Vec<u8> {
    std::fs::read(repository().join("fixtures/tunes.abc")).unwrap()
}

/// A tune that names no string has its frets, as when OxiGuitar opens it.
#[test]
fn abc_looks_as_in_oxiguitar() {
    let song = Song::read_abc_file(&tunes()).unwrap();
    assert_eq!(song.score().info.title, "The Folded Corner", "the first");
    let bars = song.score().tracks[0].staves[0].bars.iter();
    let notes = bars.flat_map(|b| &b.voices[0].beats).flat_map(|b| &b.notes);
    assert!(notes.clone().count() > 40);
    for note in notes {
        assert!(matches!(note.place, NotePlace::Fretted { fret: 0..=5, .. }));
    }
    let mut engraver = Engraver::new().unwrap();
    for layout in LAYOUTS {
        let settings = without_fields(settings(layout, Tracks::All));
        let share = difference(&mut engraver, &song, &settings).unwrap();
        assert!(share < SAME_PICTURE, "{layout:?}: {share}");
    }
    let shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    let tab = engraver.engrave(&song, &shown, WIDTH);
    assert_eq!(tab.label, "The Folded Corner");
    // A few notes in the middle of a sentence have no header to show.
    let notes = Song::read_abc("GAB cde").unwrap();
    assert!(!shown.options(&notes, WIDTH).0.header);
    assert_eq!(notes.score().initial_tempo, 0.0, "nobody wrote a tempo");
}

#[test]
fn an_abc_file_follows_the_track_settings_and_a_note_does_not() {
    let duet = "X:1\nT:\nV:1\nV:2\nK:C\nV:1\nc4|\nV:2\nG4|\n";
    let shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    let tracks = |song: Song| shown.options(&song, WIDTH).0.tracks;
    assert_eq!(tracks(Song::read_abc(duet).unwrap()), [0, 1]);
    assert_eq!(tracks(Song::read_abc_file(duet.as_bytes()).unwrap()), [0]);
    // Older files are Latin-1.
    let song = Song::read_abc_file(b"X:1\nT:Caf\xe9\nK:C\nC|\n").unwrap();
    assert_eq!(song.score().info.title, "Caf\u{e9}");
}

/// OxiGuitar's "Copy as ABC" pasted into a note: the copied bars or beats,
/// with the settings at their fullest, and nothing around them.
#[test]
fn copied_abc_is_shown_alone() {
    let mut engraver = Engraver::new().unwrap();
    let shown = settings(LayoutChoice::Vertical, Tracks::FirstTab);
    let bars = |bars| Part::Bars {
        tracks: 0..=usize::MAX,
        bars,
    };
    let beats = |from, to| Part::Beats {
        track: 0,
        staff: 0,
        voice: 0,
        from,
        to,
    };
    for (name, part, tempo) in [
        ("reference/drop-d-and-capo", bars(0..=0), true),
        ("reference/page-breaks", bars(4..=20), false),
        ("reference/page-breaks", beats((2, 1), (2, 2)), false),
        ("reference/page-breaks", beats((2, 1), (3, 0)), false),
        ("reference/page-breaks", beats((0, 0), (0, 0)), true),
    ] {
        let whole = song(&repository().join(format!("fixtures/{name}.gp")));
        let copy = Song::read_abc(&oxiguitar_abc::copy(whole.score(), &part).text).unwrap();
        let (options, _) = shown.options(&copy, WIDTH);
        assert!(!options.header, "{name}: no title and no tuning");
        assert_eq!(options.bar_numbers, BarNumbers::None, "{name}");
        assert_eq!(copy.score().initial_tempo > 0.0, tempo, "{name}");
        // The notes on their strings, of the copied part and no other.
        let notes = |score: &Score| -> Vec<_> {
            let bars = score.tracks[0].staves[0].bars.iter();
            let beats = bars.flat_map(|b| &b.voices[0].beats);
            beats
                .map(|b| {
                    (
                        b.duration.length(),
                        b.notes.iter().map(|n| n.place).collect::<Vec<_>>(),
                    )
                })
                .collect()
        };
        let cut = oxiguitar_abc::excerpt(whole.score(), &part);
        assert_eq!(notes(copy.score()), notes(&cut), "{name}");
        let share = difference(&mut engraver, &copy, &shown).unwrap();
        assert!(share < SAME_PICTURE, "{name}: {share}");
    }
}

/// The shape `src/settings.ts` sends, defaults included.
#[test]
fn the_plugin_s_default_settings_are_understood() {
    let json = std::fs::read_to_string(repository().join("tests/default-settings.json")).unwrap();
    let settings: Settings = serde_json::from_str(&json).unwrap();
    let mut keys: Vec<&str> = settings.fields.keys().map(String::as_str).collect();
    let mut ours: Vec<&str> = PageField::ALL.iter().map(|f| f.key()).collect();
    keys.sort_unstable();
    ours.sort_unstable();
    assert_eq!(keys, ours);
}
