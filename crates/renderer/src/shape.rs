// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

//! Closed shapes as SVG path data.
//!
//! Many shapes share one `<path>` ([`crate::svg`]), filled by the nonzero
//! rule. Two overlapping shapes drawn in opposite directions would cancel
//! out there and leave a hole, and TrueType and OpenType outlines do run in
//! opposite directions, so every shape is turned to run the same way.

use oxiguitar_display::{Path, PathCmd, Point, Rect};
use skrifa::outline::OutlinePen;

/// One step of a contour, ending at its last point.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Segment {
    Line(Point),
    Quad(Point, Point),
    Cubic(Point, Point, Point),
}

impl Segment {
    fn end(self) -> Point {
        match self {
            Segment::Line(p) | Segment::Quad(_, p) | Segment::Cubic(_, _, p) => p,
        }
    }
}

/// A closed line.
#[derive(Clone, Debug, PartialEq)]
struct Contour {
    start: Point,
    segments: Vec<Segment>,
}

impl Contour {
    /// Every point, control points included, from the start on.
    fn points(&self) -> impl Iterator<Item = Point> {
        std::iter::once(self.start).chain(self.segments.iter().flat_map(|s| {
            let (points, count) = match *s {
                Segment::Line(p) => ([p; 3], 1),
                Segment::Quad(a, p) => ([a, p, p], 2),
                Segment::Cubic(a, b, p) => ([a, b, p], 3),
            };
            points.into_iter().take(count)
        }))
    }

    /// Twice the area its points enclose: its sign is the way it runs.
    fn area(&self) -> f32 {
        let next = self.points().skip(1).chain(std::iter::once(self.start));
        self.points()
            .zip(next)
            .map(|(a, b)| a.x * b.y - b.x * a.y)
            .sum()
    }

    fn reversed(&self) -> Contour {
        let starts = std::iter::once(self.start).chain(self.segments.iter().map(|s| s.end()));
        let mut segments: Vec<Segment> = self
            .segments
            .iter()
            .zip(starts)
            .map(|(segment, start)| match *segment {
                Segment::Line(_) => Segment::Line(start),
                Segment::Quad(c, _) => Segment::Quad(c, start),
                Segment::Cubic(a, b, _) => Segment::Cubic(b, a, start),
            })
            .collect();
        segments.reverse();
        Contour {
            start: self.segments.last().map_or(self.start, |s| s.end()),
            segments,
        }
    }
}

/// Contours filled together, y pointing down.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Shape(Vec<Contour>);

impl Shape {
    /// A filled path of the engraver's: beams, ties, arrow heads. Its
    /// contours stand side by side, so each is turned on its own.
    pub(crate) fn from_path(path: &Path) -> Shape {
        let mut shape = Shape::default();
        for cmd in &path.cmds {
            match *cmd {
                PathCmd::MoveTo(p) => shape.start(p),
                PathCmd::LineTo(p) => shape.push(Segment::Line(p)),
                PathCmd::CubicTo(a, b, p) => shape.push(Segment::Cubic(a, b, p)),
                PathCmd::Close => {}
            }
        }
        for contour in &mut shape.0 {
            if contour.area() < 0.0 {
                *contour = contour.reversed();
            }
        }
        shape
    }

    /// A straight line with square ends, `width` thick.
    pub(crate) fn from_line(from: Point, to: Point, width: f32) -> Shape {
        let (dx, dy) = (to.x - from.x, to.y - from.y);
        let length = dx.hypot(dy);
        if length == 0.0 {
            return Shape::default();
        }
        let (nx, ny) = (-dy / length * width / 2.0, dx / length * width / 2.0);
        let corner = |p: Point, side: f32| Point::new(p.x + side * nx, p.y + side * ny);
        Shape(vec![Contour {
            start: corner(from, -1.0),
            segments: vec![
                Segment::Line(corner(to, -1.0)),
                Segment::Line(corner(to, 1.0)),
                Segment::Line(corner(from, 1.0)),
            ],
        }])
    }

    /// A rectangle.
    pub(crate) fn from_rect(r: Rect) -> Shape {
        let middle = r.y + r.height / 2.0;
        Shape::from_line(
            Point::new(r.x, middle),
            Point::new(r.right(), middle),
            r.height,
        )
    }

    fn start(&mut self, at: Point) {
        self.0.push(Contour {
            start: at,
            segments: Vec::new(),
        });
    }

    fn push(&mut self, segment: Segment) {
        if let Some(contour) = self.0.last_mut() {
            contour.segments.push(segment);
        }
    }

    /// The smallest rectangle holding every point, or `None` when empty.
    pub(crate) fn bounds(&self) -> Option<Rect> {
        let mut points = self.0.iter().flat_map(Contour::points);
        let first = points.next()?;
        let (low, high) = points.fold((first, first), |(low, high), p| {
            (
                Point::new(low.x.min(p.x), low.y.min(p.y)),
                Point::new(high.x.max(p.x), high.y.max(p.y)),
            )
        });
        Some(Rect::new(low.x, low.y, high.x - low.x, high.y - low.y))
    }

    /// Its path data. Every contour starts relative to where the one before
    /// it started, the first to the current point, so the same text draws
    /// the shape wherever the pen is.
    pub(crate) fn data(&self) -> String {
        let mut out = String::new();
        let mut pen = Pen::default();
        for contour in &self.0 {
            pen.relative(&mut out, 'm', &[contour.start]);
            let start = pen;
            for segment in &contour.segments {
                match *segment {
                    Segment::Line(p) => pen.line(&mut out, p),
                    Segment::Quad(a, p) => pen.relative(&mut out, 'q', &[a, p]),
                    Segment::Cubic(a, b, p) => pen.relative(&mut out, 'c', &[a, b, p]),
                }
            }
            out.push('z');
            pen = start;
        }
        out
    }
}

/// Reads a glyph's outline: the font's units, y pointing up, into points,
/// y pointing down.
pub(crate) struct GlyphPen {
    shape: Shape,
    scale: f32,
}

impl GlyphPen {
    pub(crate) fn new(scale: f32) -> GlyphPen {
        GlyphPen {
            shape: Shape::default(),
            scale,
        }
    }

    fn point(&self, x: f32, y: f32) -> Point {
        Point::new(x * self.scale, -y * self.scale)
    }

    /// The glyph. Its contours hold one another's holes, so they are turned
    /// together, by the area of the whole.
    pub(crate) fn finish(self) -> Shape {
        let mut shape = self.shape;
        if shape.0.iter().map(Contour::area).sum::<f32>() < 0.0 {
            for contour in &mut shape.0 {
                *contour = contour.reversed();
            }
        }
        shape
    }
}

impl OutlinePen for GlyphPen {
    fn move_to(&mut self, x: f32, y: f32) {
        self.shape.start(self.point(x, y));
    }
    fn line_to(&mut self, x: f32, y: f32) {
        self.shape.push(Segment::Line(self.point(x, y)));
    }
    fn quad_to(&mut self, cx: f32, cy: f32, x: f32, y: f32) {
        self.shape
            .push(Segment::Quad(self.point(cx, cy), self.point(x, y)));
    }
    fn curve_to(&mut self, ax: f32, ay: f32, bx: f32, by: f32, x: f32, y: f32) {
        self.shape.push(Segment::Cubic(
            self.point(ax, ay),
            self.point(bx, by),
            self.point(x, y),
        ));
    }
    fn close(&mut self) {}
}

/// Writes path data in hundredths of a point: a twentieth of a device pixel
/// on a sharp tablet, in a third of the text full precision takes. It keeps
/// where the rounded pen really is, so rounding never adds up.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Pen {
    x: i32,
    y: i32,
}

impl Pen {
    pub(crate) fn absolute(&mut self, out: &mut String, command: char, points: &[Point]) {
        self.write(out, command, points, Pen::default());
    }

    fn relative(&mut self, out: &mut String, command: char, points: &[Point]) {
        self.write(out, command, points, *self);
    }

    /// Most lines are staff lines, stems and boxes: straight along an axis.
    fn line(&mut self, out: &mut String, to: Point) {
        let (dx, dy) = (hundredths(to.x) - self.x, hundredths(to.y) - self.y);
        if dx != 0 && dy != 0 {
            return self.relative(out, 'l', &[to]);
        }
        let (command, by) = if dy == 0 { ('h', dx) } else { ('v', dy) };
        out.push(command);
        number(out, by, true);
        (self.x, self.y) = (self.x + dx, self.y + dy);
    }

    fn write(&mut self, out: &mut String, command: char, points: &[Point], origin: Pen) {
        out.push(command);
        let mut first = true;
        for p in points {
            (self.x, self.y) = (hundredths(p.x), hundredths(p.y));
            for v in [self.x - origin.x, self.y - origin.y] {
                number(out, v, first);
                first = false;
            }
        }
    }
}

fn hundredths(v: f32) -> i32 {
    (v * 100.0).round() as i32
}

/// `v` hundredths in as few characters as SVG allows: a minus sign also
/// separates numbers.
fn number(out: &mut String, v: i32, first: bool) {
    if v < 0 {
        out.push('-');
    } else if !first {
        out.push(' ');
    }
    let v = v.unsigned_abs();
    let (whole, part) = (v / 100, v % 100);
    if whole > 0 || part == 0 {
        out.push_str(&whole.to_string());
    }
    if part > 0 {
        out.push('.');
        out.push(char::from(b'0' + (part / 10) as u8));
        if !part.is_multiple_of(10) {
            out.push(char::from(b'0' + (part % 10) as u8));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn square(clockwise: bool) -> Path {
        let p = Path::new().move_to(0.0, 0.0);
        let p = if clockwise {
            p.line_to(2.0, 0.0).line_to(2.0, 2.0).line_to(0.0, 2.0)
        } else {
            p.line_to(0.0, 2.0).line_to(2.0, 2.0).line_to(2.0, 0.0)
        };
        p.close()
    }

    #[test]
    fn numbers_are_short_and_exact() {
        for (v, text) in [
            (0, "0"),
            (5, ".05"),
            (50, ".5"),
            (100, "1"),
            (1234, "12.34"),
            (-7, "-.07"),
            (-1200, "-12"),
        ] {
            let mut out = String::new();
            number(&mut out, v, true);
            assert_eq!(out, text);
        }
    }

    #[test]
    fn every_shape_runs_the_same_way() {
        let line = Shape::from_line(Point::new(5.0, 1.0), Point::new(0.0, 0.0), 1.0);
        for shape in [
            Shape::from_path(&square(true)),
            Shape::from_path(&square(false)),
            Shape::from_rect(Rect::new(1.0, 1.0, 3.0, 2.0)),
            line,
        ] {
            assert!(shape.0.iter().all(|c| c.area() > 0.0), "{shape:?}");
        }
    }

    #[test]
    fn a_reversed_curve_is_the_same_curve() {
        let contour = Contour {
            start: Point::new(0.0, 0.0),
            segments: vec![
                Segment::Cubic(
                    Point::new(1.0, 0.0),
                    Point::new(2.0, 1.0),
                    Point::new(2.0, 2.0),
                ),
                Segment::Quad(Point::new(0.0, 2.0), Point::new(0.0, 1.0)),
            ],
        };
        let back = contour.reversed();
        assert_eq!(back.start, Point::new(0.0, 1.0));
        assert_eq!(back.area(), -contour.area());
        assert_eq!(back.reversed(), contour);
    }

    #[test]
    fn path_data_is_relative() {
        let mut two = Shape::from_path(&square(true));
        two.0
            .extend(Shape::from_rect(Rect::new(3.0, 0.0, 1.0, 1.0)).0);
        assert_eq!(two.data(), "m0 0h2v2h-2zm3 0h1v1h-1z");
    }
}
