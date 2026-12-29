// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

//! The plugin's settings as they arrive from its settings tab, and the
//! engraver's options they stand for. `src/settings.ts` holds the same shape.

use std::collections::BTreeMap;
use std::sync::Arc;

use oxiguitar_display::{FontId, FontSet, Rgba, fonts::NOTO_SANS_REGULAR};
use oxiguitar_layout::{
    Align, BarNumbers, Layout, Notation, Options, PageField, PageText, Paper, TextStyle,
    TimeSymbols, default_notation,
};
use oxiguitar_model::{Score, ScoreInfo, Track};
use serde::Deserialize;

use crate::Song;

/// CSS pixels in a point: a page at zoom 1 has its printed size.
const PIXELS_PER_POINT: f32 = 96.0 / 72.0;

/// The margin of the layouts that follow the note's width, in points. A
/// printed page's margin would waste a tablet's width; this much keeps the
/// first bar number and the last bar line off the edge.
const SCREEN_MARGIN: f32 = 6.0;

/// What the settings tab holds.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Settings {
    /// How the bars are laid out.
    pub layout: LayoutChoice,
    /// The paper of the Page and Parchment layouts.
    pub paper: PaperChoice,
    /// Size of the music, 1 being its printed size.
    pub zoom: f32,
    /// Which tracks are shown.
    pub tracks: Tracks,
    /// Which staves a track shows.
    pub notation: NotationChoice,
    /// The header: the text fields, the tunings and the chord diagrams.
    pub header: bool,
    /// Dynamics markings.
    pub dynamics: bool,
    /// Which bars show their number.
    pub bar_numbers: BarNumbersChoice,
    /// 4/4 and 2/2 as symbols on the staff.
    pub time_symbols_staff: bool,
    /// 4/4 and 2/2 as symbols on the tablature.
    pub time_symbols_tab: bool,
    /// Hammer-ons and pull-offs marked H and P.
    pub hammer_pull_letters: bool,
    /// The score's own text, by [`PageField::key`].
    pub fields: BTreeMap<String, Field>,
}

/// One text field. Its font, weight and underline are the browser's
/// ([`crate::svg::Text`]), so they never come here.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Field {
    /// Drawn at all.
    pub shown: bool,
    /// In points.
    pub size: f32,
    /// Where it sits in its room.
    pub align: AlignChoice,
    /// `#rrggbb`, or `None` for the field's usual colour.
    pub colour: Option<String>,
}

/// [`Layout`], as settings name it.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
#[allow(missing_docs)]
pub enum LayoutChoice {
    Vertical,
    Horizontal,
    Page,
    Parchment,
}

/// [`Paper`], as settings name it.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[allow(missing_docs)]
pub enum PaperChoice {
    A4,
    Letter,
}

/// Which tracks a tab shows.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Tracks {
    /// The first with tablature: a song's first track is often the voice.
    FirstTab,
    /// Every track with tablature.
    AllTab,
    /// Every track.
    All,
}

/// Which staves a track shows. A track without tablature always shows
/// standard notation, or it would show nothing.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[allow(missing_docs)]
pub enum NotationChoice {
    Tab,
    Both,
    Standard,
}

/// [`BarNumbers`], as settings name it.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[allow(missing_docs)]
pub enum BarNumbersChoice {
    All,
    FirstOfRow,
    None,
}

/// [`Align`], as settings name it.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "kebab-case")]
#[allow(missing_docs)]
pub enum AlignChoice {
    Left,
    Centre,
    Right,
}

impl Settings {
    /// The engraver's options for `song` in a note `width` CSS pixels wide,
    /// and the scale to draw them at, in CSS pixels a point.
    pub(crate) fn options(&self, song: &Song, width: f32) -> (Options, f32) {
        let score = &song.score;
        let layout = match self.layout {
            LayoutChoice::Vertical => Layout::Vertical,
            LayoutChoice::Horizontal => Layout::Horizontal,
            LayoutChoice::Page => Layout::Page,
            LayoutChoice::Parchment => Layout::Parchment,
        };
        let paper = match self.paper {
            PaperChoice::A4 => Paper::A4,
            PaperChoice::Letter => Paper::Letter,
        };
        let zoomed = PIXELS_PER_POINT * self.zoom.clamp(0.25, 4.0);
        let scale = match layout {
            Layout::Vertical | Layout::Horizontal => zoomed,
            // A page keeps its bars, so it shrinks to fit a narrow note.
            Layout::Page | Layout::Parchment => zoomed.min(width / paper.size().0),
        };
        let mut options = Options::default().with_paper(paper);
        if matches!(layout, Layout::Vertical | Layout::Horizontal) {
            options.margin = SCREEN_MARGIN;
        }
        options.layout = layout;
        options.screen_width = width / scale;
        options.tracks = match song.in_note {
            // The settings choose from a file's tracks. Those in the note were
            // chosen by who wrote them there.
            Some(_) if !score.tracks.is_empty() => (0..score.tracks.len()).collect(),
            _ => self.tracks(score),
        };
        options.notation = options
            .tracks
            .iter()
            .filter_map(|i| Some((*i, self.notation(score.tracks.get(*i)?))))
            .collect();
        // The header is also where the tunings are.
        let hidden = song.in_note.unwrap_or_default();
        options.header = self.header && !(hidden.tuning && has_no_header(score));
        options.dynamics = self.dynamics;
        options.bar_numbers = match self.bar_numbers {
            _ if hidden.bar_numbers => BarNumbers::None,
            BarNumbersChoice::All => BarNumbers::All,
            BarNumbersChoice::FirstOfRow => BarNumbers::FirstOfRow,
            BarNumbersChoice::None => BarNumbers::None,
        };
        options.time_symbols = TimeSymbols {
            staff: self.time_symbols_staff,
            tab: self.time_symbols_tab,
        };
        options.hp_letters = self.hammer_pull_letters;
        options.page_text = self.page_text();
        (options, scale)
    }

    fn tracks(&self, score: &Score) -> Vec<usize> {
        let tabbed = score
            .tracks
            .iter()
            .enumerate()
            .filter(|(_, t)| default_notation(t).tablature)
            .map(|(i, _)| i);
        let chosen: Vec<usize> = match self.tracks {
            Tracks::FirstTab => tabbed.take(1).collect(),
            Tracks::AllTab => tabbed.collect(),
            Tracks::All => (0..score.tracks.len()).collect(),
        };
        // A song without tablature still shows its first track.
        if chosen.is_empty() { vec![0] } else { chosen }
    }

    fn notation(&self, track: &Track) -> Notation {
        let default = default_notation(track);
        match self.notation {
            NotationChoice::Tab => default,
            NotationChoice::Both => Notation {
                standard: true,
                ..default
            },
            NotationChoice::Standard => Notation {
                standard: true,
                tablature: false,
            },
        }
    }

    fn page_text(&self) -> PageText {
        let mut text = PageText::default();
        for (i, field) in PageField::ALL.into_iter().enumerate() {
            let Some(f) = self.fields.get(field.key()) else {
                continue;
            };
            text.set(
                field,
                TextStyle {
                    shown: f.shown,
                    font: field_font(i),
                    size: f.size.clamp(4.0, 96.0),
                    colour: f.colour.as_deref().and_then(colour),
                    // The browser underlines its own text.
                    underline: false,
                    align: match f.align {
                        AlignChoice::Left => Align::Left,
                        AlignChoice::Centre => Align::Centre,
                        AlignChoice::Right => Align::Right,
                    },
                },
            );
        }
        text
    }
}

/// Whether a song says nothing of itself: no title, and no other field.
fn has_no_header(score: &Score) -> bool {
    score.info == ScoreInfo::default()
}

/// `#rrggbb` as a colour.
fn colour(hex: &str) -> Option<Rgba> {
    let digits = hex.strip_prefix('#').filter(|d| d.len() == 6)?;
    let [_, r, g, b] = u32::from_str_radix(digits, 16).ok()?.to_be_bytes();
    Some(Rgba::rgb(r, g, b))
}

/// The first font id after the bundled music and text fonts.
const FIRST_FIELD_FONT: u8 = 2;

/// The engraver names a text's style only by its font, so each field has a
/// font id of its own, all of the one bundled face: that is how
/// [`crate::svg`] knows a field's text again among the page's.
pub(crate) fn fonts() -> FontSet {
    let mut fonts = FontSet::bundled();
    let face = Arc::new(NOTO_SANS_REGULAR.to_vec());
    for field in PageField::ALL {
        // The face is bundled and read by `FontSet::bundled` just above.
        let _ = fonts.add_face(field.key(), Arc::clone(&face), 0);
    }
    fonts
}

fn field_font(index: usize) -> FontId {
    FontId(FIRST_FIELD_FONT + index as u8)
}

/// The field whose text is set in `font`, if it is one of theirs.
pub(crate) fn field_of(font: FontId) -> Option<PageField> {
    let index = font.0.checked_sub(FIRST_FIELD_FONT)?;
    PageField::ALL.get(usize::from(index)).copied()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_field_is_known_by_its_font() {
        let fonts = fonts();
        for (i, field) in PageField::ALL.into_iter().enumerate() {
            assert_eq!(field_of(field_font(i)), Some(field));
            assert_eq!(fonts.get(field_font(i)).unwrap().name(), field.key());
        }
        assert_eq!(field_of(FontSet::MUSIC), None);
        assert_eq!(field_of(FontSet::TEXT), None);
    }

    #[test]
    fn colours_are_six_hex_digits() {
        assert_eq!(colour("#ff8c00"), Some(Rgba::rgb(0xff, 0x8c, 0)));
        for wrong in ["", "#fff", "ff8c00", "#ff8c0", "#gggggg", "#ff8c00ff"] {
            assert_eq!(colour(wrong), None, "{wrong}");
        }
    }
}
