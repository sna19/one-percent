import type { Worker } from 'tesseract.js';

/**
 * Reading a label photo in the browser: tesseract.js with Hebrew and English (Russian labels are rare here and read
 * poorly without their own data — they can be typed). The engine and the data come from the app itself (/ocr/…);
 * the first scan downloads ~4 MB, then the browser keeps them. One worker for the visit.
 */
let worker: Promise<Worker> | null = null;
let report: ((p: number) => void) | null = null;

function workerOf(): Promise<Worker> {
	worker ??= import('tesseract.js').then(({ createWorker }) =>
		createWorker(['heb', 'eng'], 1, {
			workerPath: '/ocr/worker.min.js',
			corePath: '/ocr/core',
			langPath: '/ocr/lang',
			workerBlobURL: false,
			logger: (m: { status: string; progress: number }) => {
				// loading the data is the first half, recognising the second
				const p = m.status === 'recognizing text' ? 0.5 + m.progress / 2 : m.status.startsWith('loading') ? m.progress / 2 : null;
				if (p !== null) report?.(p);
			}
		})
	);
	worker.catch(() => (worker = null));
	return worker;
}

/** the photo as pixels: an <img> first (Safari turns it by EXIF and reads HEIC), createImageBitmap if that fails */
async function decode(file: Blob): Promise<{ img: CanvasImageSource; width: number; height: number; close: () => void }> {
	const url = URL.createObjectURL(file);
	try {
		const el = new Image();
		el.decoding = 'async';
		el.src = url;
		await el.decode();
		return { img: el, width: el.naturalWidth, height: el.naturalHeight, close: () => URL.revokeObjectURL(url) };
	} catch {
		URL.revokeObjectURL(url);
		const bm = await createImageBitmap(file);
		return { img: bm, width: bm.width, height: bm.height, close: () => bm.close() };
	}
}

/**
 * The photo made readable: turned as the camera held it, 1600–2400 px on the long side (a phone's 12 MP is slow,
 * a screenshot small), grey, its contrast stretched — the table's thin digits and decimal points survive better.
 */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
	const img = await decode(file);
	const long = Math.max(img.width, img.height);
	const k = long > 2400 ? 2400 / long : long < 1600 ? 1600 / long : 1;
	const c = document.createElement('canvas');
	c.width = Math.round(img.width * k);
	c.height = Math.round(img.height * k);
	const g = c.getContext('2d', { willReadFrequently: true })!;
	g.imageSmoothingQuality = 'high';
	g.drawImage(img.img, 0, 0, c.width, c.height);
	img.close();
	const d = g.getImageData(0, 0, c.width, c.height);
	const px = d.data;
	const hist = new Uint32Array(256);
	for (let i = 0; i < px.length; i += 4) {
		const y = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
		px[i] = y;
		hist[y | 0]++;
	}
	// the 2nd and 98th percentiles become black and white
	const total = px.length / 4;
	let lo = 0;
	let hi = 255;
	for (let n = 0; lo < 255 && (n += hist[lo]) < total * 0.02; ) lo++;
	for (let n = 0; hi > 0 && (n += hist[hi]) < total * 0.02; ) hi--;
	const span = Math.max(hi - lo, 1);
	for (let i = 0; i < px.length; i += 4) {
		const v = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / span));
		px[i] = px[i + 1] = px[i + 2] = v;
	}
	g.putImageData(d, 0, 0);
	return c;
}

export async function readLabel(file: Blob, onprogress?: (p: number) => void): Promise<string> {
	report = onprogress ?? null;
	try {
		const [w, canvas] = await Promise.all([workerOf(), prepare(file)]);
		const r = await w.recognize(canvas);
		return r.data.text;
	} finally {
		report = null;
	}
}
