import { describe, expect, it } from 'vitest';
import { hash, levelOf, ROTATION, skinOf } from './skins.js';

describe('skins', () => {
	it('a chosen view stays; «каждый день другой» goes through all of them, one a day', () => {
		expect(skinOf('garden', '2026-12-08')).toBe('garden');
		expect(skinOf('classic', '2026-12-08')).toBe('classic');
		const week = Array.from({ length: ROTATION.length }, (_, i) => skinOf('rotate', `2026-12-${String(8 + i).padStart(2, '0')}`));
		expect(new Set(week).size).toBe(ROTATION.length);
		expect(skinOf('rotate', '2026-12-08')).toBe(skinOf('rotate', '2026-12-08'));
		// an unknown or old value — the rotation
		expect(ROTATION).toContain(skinOf('bogus', '2026-12-08'));
	});
	it('levels: nothing, minimum, norm, over', () => {
		expect([0, 0.5, 1, 1.5].map(levelOf)).toEqual([0, 1, 2, 3]);
	});
	it('a star keeps its place', () => {
		expect(hash(7)).toBe(hash(7));
		expect(hash(7)).not.toBe(hash(8));
		expect(hash(7)).toBeGreaterThanOrEqual(0);
		expect(hash(7)).toBeLessThan(1);
	});
});
