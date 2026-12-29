// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

//! Engraved sheets as strips of SVG paths and text.
//!
//! A song holds thousands of glyphs and lines, and an element for each would
//! make a tablet's browser slow, so a sheet is cut into strips the browser
//! can skip while they are off the screen, and in each strip everything of
//! one colour that can be painted together is one path. Colours stay roles
//! ([`Paint`]) that the plugin's style sheet resolves, so a change of theme
//! redraws nothing here.

use std::collections::HashMap;

use oxiguitar_display::{
    DisplayList, FontId, FontSet, GlyphRun, Item, Paint, Path, PathCmd, Point, Rect,
};
use oxiguitar_layout::{Align, Engraved, Layout, Options, PageField, SystemHits};
use serde::Serialize;
use skrifa::outline::DrawSettings;
use skrifa::{GlyphId, MetadataProvider, instance::LocationRef, instance::Size};

use crate::options::field_of;
use crate::shape::{GlyphPen, Pen, Shape};

/// The least width of a strip of the Horizontal layout's one line, in CSS
/// pixels: about a tablet's width, so two or three are on the screen.
const STRIP_WIDTH: f32 = 800.0;

/// One page, or one long sheet.
#[derive(Debug, Serialize)]
pub struct Sheet {
    /// In CSS pixels.
    pub width: f32,
    /// In CSS pixels.
    pub height: f32,
    /// The strips it is cut into, side by side in the Horizontal layout and
    /// top to bottom in the others.
    pub strips: Vec<Strip>,
}

/// A part of a sheet, drawn on its own.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Strip {
    /// In CSS pixels.
    pub width: f32,
    /// In CSS pixels.
    pub height: f32,
    /// The part of the sheet it shows, in points.
    pub view_box: [f32; 4],
    /// In painting order.
    pub layers: Vec<Layer>,
    /// The score's own text, over the layers.
    pub texts: Vec<Text>,
}

/// Shapes painted together.
#[derive(Debug, Serialize)]
pub struct Layer {
    /// See [`paint_name`].
    pub paint: String,
    /// The line's width in points; `None` for filled shapes.
    pub stroke: Option<f32>,
    /// SVG path data.
    pub data: String,
    /// Where its shapes are, to know what may join it.
    #[serde(skip)]
    boxes: Vec<Rect>,
}

/// A line of one of the score's text fields, which the browser draws in the
/// font the user picked.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Text {
    /// [`PageField::key`].
    pub field: &'static str,
    /// The words.
    pub text: String,
    /// See [`paint_name`].
    pub paint: String,
    /// In points.
    pub size: f32,
    /// Where `anchor` is.
    pub x: f32,
    /// The baseline.
    pub y: f32,
    /// SVG's `text-anchor`. The engraver measured the words in its own font:
    /// holding the end they are aligned to keeps them in place in any other.
    pub anchor: &'static str,
}

/// A paint as the plugin reads it: a role's name, or `#rrggbbaa`.
fn paint_name(paint: Paint) -> String {
    match paint {
        Paint::Ink => "ink".to_owned(),
        Paint::Page => "page".to_owned(),
        Paint::Accent => "accent".to_owned(),
        Paint::Muted => "muted".to_owned(),
        Paint::Warning => "warning".to_owned(),
        Paint::Custom(c) => format!("#{:02x}{:02x}{:02x}{:02x}", c.r, c.g, c.b, c.a),
    }
}

/// Whether painting a colour twice in one place shows: such shapes are
/// never painted together.
fn is_translucent(paint: Paint) -> bool {
    match paint {
        Paint::Warning => true,
        Paint::Custom(c) => c.a < 255,
        _ => false,
    }
}

/// How shapes are painted: what two of them must share to be one layer.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Style {
    paint: Paint,
    stroke: Option<f32>,
}

/// A strip while it is filled.
struct Drawing {
    area: Rect,
    layers: Vec<(Style, Layer)>,
}

impl Drawing {
    /// Paints `data`, which covers `covers`, over everything so far. It
    /// joins the nearest layer of its style that nothing painted since
    /// overlaps it in: a tab number's page-coloured box over the staff
    /// lines and the number over the box end up as three layers for the
    /// whole strip, not three for each number.
    fn paint(&mut self, style: Style, covers: Rect, data: &dyn Fn(&mut String)) {
        if !covers.intersects(&self.area) {
            return;
        }
        let mut found = None;
        if !is_translucent(style.paint) {
            for (other, layer) in self.layers.iter_mut().rev() {
                if *other == style {
                    found = Some(layer);
                    break;
                }
                if layer.boxes.iter().any(|b| b.intersects(&covers)) {
                    break;
                }
            }
        }
        if let Some(layer) = found {
            data(&mut layer.data);
            layer.boxes.push(covers);
            return;
        }
        let mut layer = Layer {
            paint: paint_name(style.paint),
            stroke: style.stroke,
            data: String::new(),
            boxes: vec![covers],
        };
        data(&mut layer.data);
        self.layers.push((style, layer));
    }
}

/// A glyph at one size: its path data and the box it fills, both from its
/// origin. `None` for a glyph with nothing to draw.
type Glyph = Option<(String, Rect)>;

/// Draws sheets, keeping the glyphs it has read from the fonts.
#[derive(Debug, Default)]
pub(crate) struct Writer {
    /// By font, glyph and size (its bits: sizes are only compared).
    glyphs: HashMap<(FontId, u16, u32), Glyph>,
}

impl Writer {
    /// The engraved score's sheets at `scale` CSS pixels a point.
    pub(crate) fn sheets(
        &mut self,
        engraved: &Engraved,
        fonts: &FontSet,
        options: &Options,
        scale: f32,
    ) -> Vec<Sheet> {
        engraved
            .pages
            .iter()
            .map(|page| {
                let areas = strips(page, &engraved.hits.systems, options.layout, scale);
                let strips = self.draw(page, areas, fonts, options, scale);
                let sum = |side: fn(&Strip) -> f32| strips.iter().map(side).sum();
                let most = |side: fn(&Strip) -> f32| strips.iter().map(side).fold(0.0, f32::max);
                let (width, height) = match options.layout {
                    Layout::Horizontal => (sum(|s| s.width), most(|s| s.height)),
                    _ => (most(|s| s.width), sum(|s| s.height)),
                };
                Sheet {
                    width,
                    height,
                    strips,
                }
            })
            .collect()
    }

    fn draw(
        &mut self,
        page: &DisplayList,
        areas: Vec<Rect>,
        fonts: &FontSet,
        options: &Options,
        scale: f32,
    ) -> Vec<Strip> {
        let mut drawings: Vec<Drawing> = areas
            .into_iter()
            .map(|area| Drawing {
                area,
                layers: Vec::new(),
            })
            .collect();
        let mut texts = Vec::new();
        let mut items = page.items.as_slice();
        while let Some((item, rest)) = items.split_first() {
            items = rest;
            match item {
                Item::Glyphs(_) => {
                    let taken = field_text(item, rest, options);
                    if let Some((text, covers, segments)) = taken {
                        texts.push((text, covers));
                        items = rest.get(segments - 1..).unwrap_or_default();
                    } else if let Item::Glyphs(run) = item {
                        self.run(&mut drawings, run, fonts);
                    }
                }
                Item::Line {
                    from,
                    to,
                    width,
                    paint,
                } => fill(&mut drawings, *paint, &Shape::from_line(*from, *to, *width)),
                Item::Rect { rect, paint } => {
                    fill(&mut drawings, *paint, &Shape::from_rect(*rect));
                }
                Item::Path {
                    path,
                    fill: filled,
                    stroke,
                } => {
                    if let Some(paint) = filled {
                        fill(&mut drawings, *paint, &Shape::from_path(path));
                    }
                    if let Some((width, paint)) = stroke {
                        let style = Style {
                            paint: *paint,
                            stroke: Some(*width),
                        };
                        let data = stroke_data(path);
                        for d in &mut drawings {
                            d.paint(style, item.bounds(), &|out| out.push_str(&data));
                        }
                    }
                }
                // Only a plugin's canvas holds pictures, never a score.
                Item::Image { .. } => {}
            }
        }
        drawings
            .into_iter()
            .map(|d| Strip {
                width: (d.area.width * scale).round(),
                height: (d.area.height * scale).round(),
                view_box: [d.area.x, d.area.y, d.area.width, d.area.height],
                texts: texts
                    .iter()
                    .filter(|(_, covers)| covers.intersects(&d.area))
                    .map(|(text, _)| text.clone())
                    .collect(),
                layers: d.layers.into_iter().map(|(_, layer)| layer).collect(),
            })
            .collect()
    }

    fn run(&mut self, drawings: &mut [Drawing], run: &GlyphRun, fonts: &FontSet) {
        let style = Style {
            paint: run.paint,
            stroke: None,
        };
        for g in &run.glyphs {
            let glyph = self
                .glyphs
                .entry((run.font, g.id, run.size.to_bits()))
                .or_insert_with(|| outline(fonts, run.font, g.id, run.size));
            let Some((data, covers)) = glyph else {
                continue;
            };
            let at = Point::new(run.origin.x + g.x, run.origin.y);
            let covers = Rect::new(
                covers.x + at.x,
                covers.y + at.y,
                covers.width,
                covers.height,
            );
            for d in drawings.iter_mut() {
                d.paint(style, covers, &|out| {
                    Pen::default().absolute(out, 'M', &[at]);
                    out.push_str(data);
                });
            }
        }
    }
}

fn fill(drawings: &mut [Drawing], paint: Paint, shape: &Shape) {
    let Some(covers) = shape.bounds() else {
        return;
    };
    let data = shape.data();
    let style = Style {
        paint,
        stroke: None,
    };
    for d in drawings {
        d.paint(style, covers, &|out| {
            // Placed by its own coordinates: its first move is absolute.
            out.push('M');
            out.push_str(data.trim_start_matches('m'));
        });
    }
}

/// An open or closed line's path data.
fn stroke_data(path: &Path) -> String {
    let mut out = String::new();
    let mut pen = Pen::default();
    for cmd in &path.cmds {
        match *cmd {
            PathCmd::MoveTo(p) => pen.absolute(&mut out, 'M', &[p]),
            PathCmd::LineTo(p) => pen.absolute(&mut out, 'L', &[p]),
            PathCmd::CubicTo(a, b, p) => pen.absolute(&mut out, 'C', &[a, b, p]),
            PathCmd::Close => out.push('z'),
        }
    }
    out
}

fn outline(fonts: &FontSet, font: FontId, glyph: u16, size: f32) -> Glyph {
    let data = fonts.get(font)?;
    let face = data.font_ref();
    let outline = face.outline_glyphs().get(GlyphId::new(u32::from(glyph)))?;
    let mut pen = GlyphPen::new(size / f32::from(data.units_per_em().max(1)));
    let settings = DrawSettings::unhinted(Size::unscaled(), LocationRef::default());
    outline.draw(settings, &mut pen).ok()?;
    let shape = pen.finish();
    Some((shape.data(), shape.bounds()?))
}

/// The text of one of the score's fields starting at `item`, the box it
/// covers, and how many items it takes. The engraver splits a text where its
/// font lacks a character that the music font has (F♯), into runs that
/// follow one another; the browser finds a font for each character by
/// itself, so here they are one text again.
fn field_text(item: &Item, rest: &[Item], options: &Options) -> Option<(Text, Rect, usize)> {
    let mut runs: Vec<&GlyphRun> = Vec::new();
    let mut end = 0.0;
    for item in std::iter::once(item).chain(rest) {
        let Item::Glyphs(run) = item else { break };
        let follows = runs.last().is_none_or(|last| {
            last.size == run.size && (run.origin.x - end).abs() < 0.01 && last.font != run.font
        });
        if !follows {
            break;
        }
        end = run.origin.x + run.glyphs.last().map_or(0.0, |g| g.x + g.advance);
        runs.push(run);
    }
    let (own, field) = runs.iter().find_map(|r| Some((*r, field_of(r.font)?)))?;
    let start = runs.first()?.origin.x;
    let align = options.page_text.get(field).align;
    // A section's name follows its boxed letter: only alone does it sit at
    // the end it is aligned to, so it always starts where the engraver says.
    let align = if field == PageField::Sections {
        Align::Left
    } else {
        align
    };
    let (anchor, x) = match align {
        Align::Left => ("start", start),
        Align::Centre => ("middle", (start + end) / 2.0),
        Align::Right => ("end", end),
    };
    // Room for a font twice as wide as the engraver's.
    let slack = end - start;
    let covers = Rect::new(
        start - slack,
        own.origin.y - own.size,
        3.0 * slack,
        1.5 * own.size,
    );
    let text = Text {
        field: field.key(),
        text: runs.iter().map(|r| r.text.as_str()).collect(),
        paint: paint_name(own.paint),
        size: own.size,
        x,
        y: own.origin.y,
        anchor,
    };
    Some((text, covers, runs.len()))
}

/// Where a sheet is cut: between the systems of the layouts that scroll
/// down, at bar lines of the Horizontal layout's one line, and nowhere on a
/// page, which is no taller than a screen or two. Every edge is on a whole
/// CSS pixel: a strip a fraction of a pixel wide or tall would be scaled to
/// fit, blurring its lines and showing a seam at every cut.
fn strips(page: &DisplayList, systems: &[SystemHits], layout: Layout, scale: f32) -> Vec<Rect> {
    let whole = |v: f32| (v * scale).round() / scale;
    // Up, so the last line isn't cut; but not for what rounding added.
    let whole_up = |v: f32| (v * scale - 0.01).ceil() / scale;
    let (width, height) = (whole_up(page.width), whole_up(page.height));
    match layout {
        Layout::Page => vec![Rect::new(0.0, 0.0, width, height)],
        Layout::Vertical | Layout::Parchment => {
            let cuts = systems
                .windows(2)
                .filter_map(|w| Some(whole((w.first()?.bottom + w.last()?.top) / 2.0)));
            spans(cuts, height)
                .map(|(top, bottom)| Rect::new(0.0, top, width, bottom - top))
                .collect()
        }
        Layout::Horizontal => {
            let bars = systems
                .iter()
                .filter_map(|s| s.staves.first())
                .flat_map(|s| &s.bars)
                .map(|b| whole(b.start));
            let mut last = 0.0;
            let cuts = bars.filter(|x| {
                let far = (x - last) * scale >= STRIP_WIDTH;
                if far {
                    last = *x;
                }
                far
            });
            spans(cuts, width)
                .map(|(left, right)| Rect::new(left, 0.0, right - left, height))
                .collect()
        }
    }
}

/// From 0 to `end`, cut at `cuts`.
fn spans(cuts: impl Iterator<Item = f32>, end: f32) -> impl Iterator<Item = (f32, f32)> {
    let mut start = 0.0;
    cuts.chain(std::iter::once(end))
        .map(move |cut| (std::mem::replace(&mut start, cut), cut))
}
