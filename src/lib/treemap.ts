/**
 * 19.12.2026 — a squarified treemap (Bruls, Huizing, van Wijk 2000): rectangles with areas in proportion to the
 * values, kept as close to squares as the values allow, so every name stays readable. Largest first, top-left.
 */
export interface Cell<T> {
	item: T;
	x: number;
	y: number;
	w: number;
	h: number;
}

const worst = (row: number[], side: number) => {
	const s = row.reduce((a, b) => a + b, 0);
	const max = Math.max(...row);
	const min = Math.min(...row);
	return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
};

export function treemap<T>(items: T[], valueOf: (x: T) => number, width: number, height: number): Cell<T>[] {
	const list = items.map((item) => ({ item, v: valueOf(item) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
	const total = list.reduce((a, b) => a + b.v, 0);
	if (!total || width <= 0 || height <= 0) return [];
	const scale = (width * height) / total;
	const areas = list.map((x) => x.v * scale);
	const out: Cell<T>[] = [];
	let x = 0;
	let y = 0;
	let w = width;
	let h = height;
	let i = 0;
	while (i < areas.length) {
		const side = Math.min(w, h);
		const row = [areas[i]];
		let j = i + 1;
		while (j < areas.length && worst([...row, areas[j]], side) <= worst(row, side)) row.push(areas[j++]);
		const sum = row.reduce((a, b) => a + b, 0);
		if (w >= h) {
			// a column on the left
			const cw = sum / h;
			let cy = y;
			row.forEach((a, k) => {
				const ch = a / cw;
				out.push({ item: list[i + k].item, x, y: cy, w: cw, h: ch });
				cy += ch;
			});
			x += cw;
			w -= cw;
		} else {
			// a row on top
			const rh = sum / w;
			let cx = x;
			row.forEach((a, k) => {
				const cw = a / rh;
				out.push({ item: list[i + k].item, x: cx, y, w: cw, h: rh });
				cx += cw;
			});
			y += rh;
			h -= rh;
		}
		i = j;
	}
	return out;
}
