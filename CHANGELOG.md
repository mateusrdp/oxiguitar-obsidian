# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.1] - 2026-12-29

### Changed

- `npm run build` no longer needs Rust: the compiled renderer is in the repository, in `pkg/`, and CI checks that it is what the Rust source builds.

## [1.0.0] - 2026-12-29

### Added

- Guitar Pro 7 and 8 files (`.gp`) shown in notes, from an `oxiguitar` code block that names the file.
- Settings for the tracks, the notation, the layout, the size, the colours, and the font, size, style, alignment and colour of every text field.
