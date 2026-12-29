/* tslint:disable */
/* eslint-disable */

/**
 * The fonts, read once for every song.
 */
export class Engraver {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Engraves `song` for a note `width` CSS pixels wide. `settings` is
     * [`Settings`] as JSON and the answer [`Tab`] as JSON: one string costs
     * less to hand from the worker to the window than thousands of objects.
     */
    engrave(song: Song, settings: string, width: number): string;
    /**
     * An engraver with the bundled fonts.
     */
    constructor();
}

/**
 * A song, read.
 */
export class Song {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Reads the bytes of an ABC file: its first song.
     */
    static readAbcFile(data: Uint8Array | number[]): Song;
    /**
     * Reads a song written as ABC: the first, if the text has several.
     */
    static readAbc(text: string): Song;
    /**
     * Reads a song written as alphaTex; the error says where in the text it
     * is.
     */
    static readAlphatex(text: string): Song;
    /**
     * Reads a song written in the note as MusicXML.
     */
    static readMusicxmlText(text: string): Song;
    /**
     * Reads the bytes of a MusicXML file, compressed or not.
     */
    static readMusicxml(data: Uint8Array | number[]): Song;
    /**
     * Reads a file's bytes; the error is a sentence for the reader.
     */
    static read(data: Uint8Array | number[]): Song;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_engraver_free: (a: number, b: number) => void;
    readonly __wbg_song_free: (a: number, b: number) => void;
    readonly engraver_engrave: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly engraver_new: () => [number, number, number];
    readonly song_read: (a: number, b: number) => [number, number, number];
    readonly song_readAbc: (a: number, b: number) => [number, number, number];
    readonly song_readAbcFile: (a: number, b: number) => [number, number, number];
    readonly song_readAlphatex: (a: number, b: number) => [number, number, number];
    readonly song_readMusicxml: (a: number, b: number) => [number, number, number];
    readonly song_readMusicxmlText: (a: number, b: number) => [number, number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
