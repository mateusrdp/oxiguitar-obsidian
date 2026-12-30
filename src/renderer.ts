// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Mateus Rocha de Paula and the OxiGuitar contributors

import type { Request, Response, Tab, Written } from "./messages";
import type { EngraverSettings } from "./settings";
import program from "worker:./worker.ts";

type Waiting = { resolve: (result: string) => void; reject: (error: Error) => void };
type WithoutId<R> = R extends Request ? Omit<R, "id"> : never;

/** The window's side of the worker, which starts with the first tab shown. */
export class Renderer {
	private worker: Worker | null = null;
	private readonly waiting = new Map<number, Waiting>();
	private requests = 0;
	private songs = 0;

	/** Reads a song, which stays open until `close`. */
	async open(written: Written): Promise<number> {
		const song = ++this.songs;
		const { data } = written;
		await this.ask({ kind: "open", song, written }, typeof data === "string" ? [] : [data]);
		return song;
	}

	async engrave(song: number, settings: EngraverSettings, width: number): Promise<Tab> {
		const request = { kind: "engrave", song, settings: JSON.stringify(settings), width } as const;
		return JSON.parse(await this.ask(request)) as Tab;
	}

	close(song: number): void {
		// A stopped worker has no songs left to close.
		if (this.worker) void this.ask({ kind: "close", song });
	}

	stop(): void {
		this.worker?.terminate();
		this.worker = null;
		this.fail(new Error("OxiGuitar was turned off."));
	}

	private ask(request: WithoutId<Request>, transfer: Transferable[] = []): Promise<string> {
		const worker = (this.worker ??= this.start());
		const id = ++this.requests;
		return new Promise((resolve, reject) => {
			this.waiting.set(id, { resolve, reject });
			worker.postMessage({ ...request, id }, transfer);
		});
	}

	private start(): Worker {
		// Obsidian installs main.js alone, so the worker's program travels
		// in it and is started from memory.
		const url = URL.createObjectURL(new Blob([program], { type: "text/javascript" }));
		const worker = new Worker(url, { name: "OxiGuitar" });
		worker.addEventListener("message", (event: MessageEvent<Response>) => {
			URL.revokeObjectURL(url);
			const message = event.data;
			const waiting = this.waiting.get(message.id);
			this.waiting.delete(message.id);
			if ("error" in message) waiting?.reject(new Error(message.error));
			else waiting?.resolve(message.result);
		});
		worker.addEventListener("error", (event) => {
			this.fail(new Error(event.message || "OxiGuitar's worker could not start."));
		});
		return worker;
	}

	private fail(error: Error): void {
		for (const { reject } of this.waiting.values()) reject(error);
		this.waiting.clear();
	}
}
