// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

//! `oxiguitar-obsidian-bindgen MODULE.wasm FOLDER`: what the wasm-bindgen
//! program does for our one module. A crate of the workspace rather than an
//! installed program, so Cargo.lock keeps it at the renderer's version, which
//! it must match, and a build needs nothing but cargo and npm.

use std::process::ExitCode;

use wasm_bindgen_cli_support::Bindgen;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [module, folder] = args.as_slice() else {
        eprintln!("usage: oxiguitar-obsidian-bindgen MODULE.wasm FOLDER");
        return ExitCode::from(2);
    };
    let written = Bindgen::new()
        .input_path(module)
        .out_name("renderer")
        .typescript(true)
        .web(true)
        // The worker hands the module over itself: there is no file beside a
        // plugin's main.js to fetch it from.
        .and_then(|b| b.omit_default_module_path(true).generate(folder));
    match written {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("{e:?}");
            ExitCode::FAILURE
        }
    }
}
