// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

//! The Obsidian plugin's renderer: reads a Guitar Pro 7 or 8 file with
//! OxiGuitar's reader and engraves it with OxiGuitar's engraver, so a tab in
//! a note looks as it does in OxiGuitar. Compiled to WebAssembly and run in
//! a worker (`src/worker.ts`); an ordinary Rust library for the tests.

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

/// A song read from a file.
#[wasm_bindgen]
#[derive(Debug)]
pub struct Song(Score);

#[wasm_bindgen]
impl Song {
    /// Reads a file's bytes; the error is a sentence for the reader.
    pub fn read(data: &[u8]) -> Result<Song, String> {
        oxiguitar_formats::read(data)
            .map(|file| Song(file.score))
            .map_err(|e| e.to_string())
    }
}

impl Song {
    /// The score as OxiGuitar holds it.
    pub fn score(&self) -> &Score {
        &self.0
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
        let score = &song.0;
        let (options, scale) = settings.options(score, width.max(1.0));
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
