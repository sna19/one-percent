import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/**
 * The OCR of the label photo runs in the phone's browser (tesseract.js): no photo leaves the app, no key, no fee.
 * Its worker, its WebAssembly core and the Hebrew and English data are served from the app's own packages — not
 * from a CDN — so it works behind the lock and the same on every visit. GET /ocr/worker.min.js, /ocr/core/<file>,
 * /ocr/lang/<heb|eng>.traineddata.gz.
 */
const require = createRequire(import.meta.url);
const dirOf = (pkg: string) => dirname(require.resolve(`${pkg}/package.json`));

function pathOf(file: string): string | null {
	if (file === 'worker.min.js') return join(dirOf('tesseract.js'), 'dist', 'worker.min.js');
	const core = file.match(/^core\/(tesseract-core[a-z-]*\.(?:wasm\.js|wasm|js))$/);
	if (core) return join(dirOf('tesseract.js-core'), core[1]);
	// best_int: the accurate LSTM models, quantised — heb 0.6 MB, eng 3 MB
	const lang = file.match(/^lang\/(heb|eng)\.traineddata\.gz$/);
	if (lang) return join(dirOf(`@tesseract.js-data/${lang[1]}`), '4.0.0_best_int', `${lang[1]}.traineddata.gz`);
	return null;
}

const TYPES: Record<string, string> = { js: 'text/javascript', wasm: 'application/wasm', gz: 'application/octet-stream' };

export async function GET({ params }) {
	const path = pathOf(params.file);
	if (!path) error(404, 'Not found');
	const body = await readFile(path).catch(() => null);
	if (!body) error(404, 'Not found');
	return new Response(body, {
		headers: { 'content-type': TYPES[path.split('.').pop()!] ?? 'application/octet-stream', 'cache-control': 'public, max-age=2592000' }
	});
}
