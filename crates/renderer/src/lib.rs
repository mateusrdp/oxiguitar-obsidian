// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

//! The Obsidian plugin's renderer: reads a Guitar Pro 7 or 8 file, MusicXML,
//! ABC or alphaTex with OxiGuitar's readers and engraves it with OxiGuitar's
//! engraver, so a tab in a note looks as it does in OxiGuitar. Compiled to
//! WebAssembly and run in a worker (`src/worker.ts`); an ordinary Rust library
//! for the tests.

use oxiguitar_display::{FontSet, fonts::BRAVURA_METADATA, smufl::Metadata};
use oxiguitar_model::Score;
use serde::Serialize;
use wasm_bindgen::prelude::wasm_bindgen;

mod options;
mod shape;
mod svg;
#[cfg(test)]
mod tests;

pub use options::{
    AlignChoice, BarNumbersChoice, Field, LayoutChoice, NotationChoice, PaperChoice, Settings,
    Tracks,
};
pub use svg::{Layer, Sheet, Strip, Text};

/// A tab ready to show.
#[derive(Debug, Serialize)]
pub struct Tab {
    /// "Title, Artist", for screen readers.
    pub label: String,
    /// Its pages, or its one long sheet.
    pub sheets: Vec<Sheet>,
}

/// A song, read.
#[wasm_bindgen]
#[derive(Debug)]
pub struct Song {
    score: Score,
    /// It is written in the note, so its tracks were chosen by who wrote it.
    in_note: bool,
    hidden: Hidden,
}

/// What a song asks not to be shown, beside its tempo.
#[derive(Clone, Copy, Debug, Default)]
struct Hidden {
    /// Its tunings and chord diagrams, where nothing else is in the header.
    tuning: bool,
    bar_numbers: bool,
}

#[wasm_bindgen]
impl Song {
    /// Reads a file's bytes; the error is a sentence for the reader.
    pub fn read(data: &[u8]) -> Result<Song, String> {
        oxiguitar_formats::read(data)
            .map(|file| Song {
                score: file.score,
                in_note: false,
                hidden: Hidden::default(),
            })
            .map_err(|e| e.to_string())
    }

    /// Reads the bytes of a MusicXML file, compressed or not.
    #[wasm_bindgen(js_name = readMusicxml)]
    pub fn read_musicxml(data: &[u8]) -> Result<Song, String> {
        let mut song = oxiguitar_musicxml_plugin::read_score(data).map_err(|e| e.message)?;
        // As OxiGuitar does when it opens one: most programs write notes and
        // no strings or frets.
        oxiguitar_edit::finger_pitched(&mut song.score);
        oxiguitar_edit::plain_spellings(&mut song.score);
        if song.hidden.tempo {
            hide_tempo(&mut song.score);
        }
        Ok(Song {
            score: song.score,
            in_note: false,
            hidden: Hidden {
                tuning: false,
                bar_numbers: song.hidden.bar_numbers,
            },
        })
    }

    /// Reads a song written in the note as MusicXML.
    #[wasm_bindgen(js_name = readMusicxmlText)]
    pub fn read_musicxml_text(text: &str) -> Result<Song, String> {
        // The mark of UTF-8, which this is, whatever encoding the first line
        // names: that was the file's it was copied from.
        let song = Song::read_musicxml(format!("\u{feff}{text}").as_bytes())?;
        Ok(Song {
            in_note: true,
            hidden: Hidden {
                // MusicXML gives strings a tuning and has no word for showing it.
                tuning: true,
                ..song.hidden
            },
            ..song
        })
    }

    /// Reads a song written as alphaTex; the error says where in the text it
    /// is.
    #[wasm_bindgen(js_name = readAlphatex)]
    pub fn read_alphatex(text: &str) -> Result<Song, String> {
        let mut song = oxiguitar_alphatex::read(text).map_err(|e| e.to_string())?;
        if song.hidden.tempo {
            hide_tempo(&mut song.score);
        }
        Ok(Song {
            score: song.score,
            in_note: true,
            hidden: Hidden {
                tuning: song.hidden.tuning,
                bar_numbers: song.hidden.bar_numbers,
            },
        })
    }

    /// Reads a song written as ABC: the first, if the text has several.
    #[wasm_bindgen(js_name = readAbc)]
    pub fn read_abc(text: &str) -> Result<Song, String> {
        let mut song = oxiguitar_abc::read(text, 0).map_err(|e| e.to_string())?;
        // As OxiGuitar does when it opens a song: tunes seldom say on which
        // string a note is.
        oxiguitar_edit::finger_pitched(&mut song.score);
        if song.hidden.tempo {
            hide_tempo(&mut song.score);
        }
        Ok(Song {
            score: song.score,
            in_note: true,
            hidden: Hidden {
                // ABC has no word to show or hide a tuning.
                tuning: true,
                bar_numbers: song.hidden.bar_numbers,
            },
        })
    }

    /// Reads the bytes of an ABC file: its first song.
    #[wasm_bindgen(js_name = readAbcFile)]
    pub fn read_abc_file(data: &[u8]) -> Result<Song, String> {
        Ok(Song {
            in_note: false,
            ..Song::read_abc(&oxiguitar_abc::decode(data))?
        })
    }
}

/// The engraver marks the tempo a song starts in, and has no choice for it,
/// but passes over one that is no tempo.
fn hide_tempo(score: &mut Score) {
    score.initial_tempo = 0.0;
}

impl Song {
    /// The score as OxiGuitar holds it.
    pub fn score(&self) -> &Score {
        &self.score
    }
}

/// The fonts, read once for every song.
#[wasm_bindgen]
#[derive(Debug)]
pub struct Engraver {
    fonts: FontSet,
    metadata: Metadata,
    writer: svg::Writer,
}

#[wasm_bindgen]
impl Engraver {
    /// An engraver with the bundled fonts.
    #[wasm_bindgen(constructor)]
    pub fn new() -> Result<Engraver, String> {
        Ok(Engraver {
            fonts: options::fonts(),
            metadata: Metadata::parse(BRAVURA_METADATA).map_err(|e| e.to_string())?,
            writer: svg::Writer::default(),
        })
    }

    /// Engraves `song` for a note `width` CSS pixels wide. `settings` is
    /// [`Settings`] as JSON and the answer [`Tab`] as JSON: one string costs
    /// less to hand from the worker to the window than thousands of objects.
    #[wasm_bindgen(js_name = engrave)]
    pub fn engrave_json(
        &mut self,
        song: &Song,
        settings: &str,
        width: f32,
    ) -> Result<String, String> {
        let settings = serde_json::from_str(settings).map_err(|e| e.to_string())?;
        serde_json::to_string(&self.engrave(song, &settings, width)).map_err(|e| e.to_string())
    }
}

impl Engraver {
    /// Engraves `song` for a note `width` CSS pixels wide.
    pub fn engrave(&mut self, song: &Song, settings: &Settings, width: f32) -> Tab {
        let score = &song.score;
        let (options, scale) = settings.options(song, width.max(1.0));
        let engraved = oxiguitar_layout::engrave(score, &self.fonts, &self.metadata, &options);
        let label: Vec<&str> = [&score.info.title, &score.info.artist]
            .into_iter()
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .collect();
        Tab {
            label: label.join(", "),
            sheets: self.writer.sheets(&engraved, &self.fonts, &options, scale),
        }
    }
}
