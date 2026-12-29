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
//!
//! A tab stands among a note's other text, in a callout, a list or a canvas
//! card as well as on the page, so it has no background of its own: where
//! OxiGuitar covers the staff lines behind a tab number with a box of the
//! page's colour, the lines are cut instead ([`cut_lines`]).

use std::borrow::Cow;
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
    /// A role's name ("ink", "page", "muted"...), or `#rrggbbaa`.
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
    /// A role's name ("ink", "page", "muted"...), or `#rrggbbaa`.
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

/// How marks are painted: what two of them must share to be one layer.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Style {
    paint: Paint,
    stroke: Option<f32>,
}

/// Something the engraver drew, as path data.
#[derive(Clone, Debug)]
struct Mark {
    style: Style,
    covers: Rect,
    data: String,
    /// It is a rectangle filling `covers`: a line along an axis, or a box.
    straight: bool,
}

impl Mark {
    fn filled(paint: Paint, shape: &Shape, straight: bool) -> Option<Mark> {
        Some(Mark {
            style: Style {
                paint,
                stroke: None,
            },
            covers: shape.bounds()?,
            // Placed by its own coordinates: its first move is absolute.
            data: shape.data().replacen('m', "M", 1),
            straight,
        })
    }

    fn hides(&self) -> bool {
        self.straight && self.style.paint == Paint::Page
    }
}

/// Whether two rectangles share more than an edge.
fn overlap(a: &Rect, b: &Rect) -> bool {
    const EDGE: f32 = 0.01;
    a.x + EDGE < b.right()
        && b.x + EDGE < a.right()
        && a.y + EDGE < b.bottom()
        && b.y + EDGE < a.bottom()
}

/// `marks` without the page-coloured boxes that hide only lines, and with
/// those lines cut there. A box over anything else (a bar's colour, a slur)
/// or over part of a line's thickness stays, in the page's colour.
fn cut_lines(marks: Vec<&Mark>) -> Vec<Cow<'_, Mark>> {
    let gaps: Vec<bool> = marks
        .iter()
        .enumerate()
        .map(|(i, mark)| {
            mark.hides()
                && marks.iter().take(i).all(|under| {
                    under.hides()
                        || !overlap(&under.covers, &mark.covers)
                        || (under.straight && remains(under.covers, &mark.covers).is_some())
                })
        })
        .collect();
    let mut out = Vec::with_capacity(marks.len());
    for (i, mark) in marks.iter().enumerate() {
        if gaps.get(i) == Some(&true) {
            continue;
        }
        let over = marks.iter().zip(&gaps).skip(i + 1);
        let over: Vec<&Rect> = over
            .filter(|(m, gap)| **gap && mark.straight && overlap(&mark.covers, &m.covers))
            .map(|(m, _)| &m.covers)
            .collect();
        if over.is_empty() {
            out.push(Cow::Borrowed(*mark));
            continue;
        }
        let mut pieces = vec![mark.covers];
        for gap in over {
            pieces = pieces
                .into_iter()
                .flat_map(|piece| {
                    if overlap(&piece, gap) {
                        remains(piece, gap).unwrap_or_default()
                    } else {
                        vec![piece]
                    }
                })
                .collect();
        }
        let pieces = pieces.into_iter().map(Shape::from_rect);
        out.extend(
            pieces
                .filter_map(|shape| Mark::filled(mark.style.paint, &shape, true))
                .map(Cow::Owned),
        );
    }
    out
}

/// What `gap` leaves of a line it crosses from side to side; `None` when it
/// doesn't, and the rest would not be a line.
fn remains(line: Rect, gap: &Rect) -> Option<Vec<Rect>> {
    let across = gap.y <= line.y && gap.bottom() >= line.bottom();
    let down = gap.x <= line.x && gap.right() >= line.right();
    let ends = if across {
        [
            Rect::new(line.x, line.y, gap.x - line.x, line.height),
            Rect::new(gap.right(), line.y, line.right() - gap.right(), line.height),
        ]
    } else if down {
        [
            Rect::new(line.x, line.y, line.width, gap.y - line.y),
            Rect::new(
                line.x,
                gap.bottom(),
                line.width,
                line.bottom() - gap.bottom(),
            ),
        ]
    } else {
        return None;
    };
    let kept = ends.into_iter().filter(|r| r.width > 0.0 && r.height > 0.0);
    Some(kept.collect())
}

/// `marks` as layers, in painting order. A mark joins the nearest layer of
/// its style that nothing painted since overlaps it in, so what is painted
/// over what never changes, and a strip is a few layers however many notes
/// it has.
fn layers<'m>(marks: impl IntoIterator<Item = Cow<'m, Mark>>) -> Vec<Layer> {
    let mut layers: Vec<(Style, Layer)> = Vec::new();
    for mark in marks {
        let mut found = None;
        if !is_translucent(mark.style.paint) {
            for (style, layer) in layers.iter_mut().rev() {
                if *style == mark.style {
                    found = Some(layer);
                    break;
                }
                if layer.boxes.iter().any(|b| b.intersects(&mark.covers)) {
                    break;
                }
            }
        }
        if let Some(layer) = found {
            layer.data.push_str(&mark.data);
            layer.boxes.push(mark.covers);
            continue;
        }
        let layer = Layer {
            paint: paint_name(mark.style.paint),
            stroke: mark.style.stroke,
            data: mark.data.clone(),
            boxes: vec![mark.covers],
        };
        layers.push((mark.style, layer));
    }
    layers.into_iter().map(|(_, layer)| layer).collect()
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
        let mut marks = Vec::new();
        let mut texts = Vec::new();
        let mut items = page.items.as_slice();
        while let Some((item, rest)) = items.split_first() {
            items = rest;
            match item {
                Item::Glyphs(run) => {
                    if let Some((text, covers, runs)) = field_text(item, rest, options) {
                        texts.push((text, covers));
                        items = rest.get(runs - 1..).unwrap_or_default();
                    } else {
                        self.run(&mut marks, run, fonts);
                    }
                }
                Item::Line {
                    from,
                    to,
                    width,
                    paint,
                } => {
                    let straight = from.x == to.x || from.y == to.y;
                    let shape = Shape::from_line(*from, *to, *width);
                    marks.extend(Mark::filled(*paint, &shape, straight));
                }
                Item::Rect { rect, paint } => {
                    marks.extend(Mark::filled(*paint, &Shape::from_rect(*rect), true));
                }
                Item::Path { path, fill, stroke } => {
                    if let Some(paint) = fill {
                        marks.extend(Mark::filled(*paint, &Shape::from_path(path), false));
                    }
                    if let Some((width, paint)) = stroke {
                        marks.push(Mark {
                            style: Style {
                                paint: *paint,
                                stroke: Some(*width),
                            },
                            covers: item.bounds(),
                            data: stroke_data(path),
                            straight: false,
                        });
                    }
                }
                // Only a plugin's canvas holds pictures, never a score.
                Item::Image { .. } => {}
            }
        }
        areas
            .into_iter()
            .map(|area| {
                let inside = marks.iter().filter(|m| m.covers.intersects(&area));
                let texts = texts.iter().filter(|(_, covers)| covers.intersects(&area));
                Strip {
                    width: (area.width * scale).round(),
                    height: (area.height * scale).round(),
                    view_box: [area.x, area.y, area.width, area.height],
                    layers: layers(cut_lines(inside.collect())),
                    texts: texts.map(|(text, _)| text.clone()).collect(),
                }
            })
            .collect()
    }

    fn run(&mut self, marks: &mut Vec<Mark>, run: &GlyphRun, fonts: &FontSet) {
        for g in &run.glyphs {
            let glyph = self
                .glyphs
                .entry((run.font, g.id, run.size.to_bits()))
                .or_insert_with(|| outline(fonts, run.font, g.id, run.size));
            let Some((outline, covers)) = glyph else {
                continue;
            };
            let at = Point::new(run.origin.x + g.x, run.origin.y);
            let mut data = String::with_capacity(outline.len() + 16);
            Pen::default().absolute(&mut data, 'M', &[at]);
            data.push_str(outline);
            marks.push(Mark {
                style: Style {
                    paint: run.paint,
                    stroke: None,
                },
                covers: Rect::new(
                    covers.x + at.x,
                    covers.y + at.y,
                    covers.width,
                    covers.height,
                ),
                data,
                straight: false,
            });
        }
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
