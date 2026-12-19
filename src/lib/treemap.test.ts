import { describe, expect, it } from 'vitest';
import { treemap } from './treemap.js';

describe('treemap (19.12.2026)', () => {
	const area = (c: { w: number; h: number }) => c.w * c.h;

	it('fills the box, areas in proportion, nothing outside or overlapping', () => {
		const cells = treemap([6, 6, 4, 3, 2, 2, 1], (v) => v, 300, 200);
		expect(cells).toHaveLength(7);
		expect(cells.reduce((s, c) => s + area(c), 0)).toBeCloseTo(60_000, 3);
		for (const c of cells) {
			expect(area(c)).toBeCloseTo((c.item / 24) * 60_000, 3);
			expect(c.x).toBeGreaterThanOrEqual(-1e-9);
			expect(c.y).toBeGreaterThanOrEqual(-1e-9);
			expect(c.x + c.w).toBeLessThanOrEqual(300 + 1e-9);
			expect(c.y + c.h).toBeLessThanOrEqual(200 + 1e-9);
		}
		for (const a of cells)
			for (const b of cells)
				if (a !== b) {
					const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
					const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
					expect(ox > 1e-6 && oy > 1e-6).toBe(false);
				}
	});

	it('largest first, top-left; zero values left out; nothing to draw — nothing', () => {
		const cells = treemap([{ n: 'a', v: 1 }, { n: 'b', v: 5 }, { n: 'c', v: 0 }], (x) => x.v, 100, 100);
		expect(cells.map((c) => c.item.n)).toEqual(['b', 'a']);
		expect([cells[0].x, cells[0].y]).toEqual([0, 0]);
		expect(treemap([0, 0], (v) => v, 100, 100)).toEqual([]);
	});

	it('cells stay near squares', () => {
		const cells = treemap([1, 1, 1, 1], (v) => v, 200, 200);
		for (const c of cells) expect(Math.max(c.w / c.h, c.h / c.w)).toBeLessThan(1.01);
	});
});
