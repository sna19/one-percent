import { describe, expect, it } from 'vitest';
import { manifestHref, startName, startOf } from './startScreen.js';

describe('start screen of a Home Screen icon (owner 28.12.2026)', () => {
	it('keeps a path of this app with its query', () => {
		expect(startOf('/food')).toBe('/food');
		expect(startOf('/?tab=week')).toBe('/?tab=week');
		expect(startOf('/memory?x=1')).toBe('/memory?x=1');
	});
	it('falls back to «/» for anything else', () => {
		for (const bad of [null, '', 'food', '//evil.example/x', 'https://evil.example/', '/\\evil', '/' + 'a'.repeat(400)]) expect(startOf(bad)).toBe('/');
	});
	it('names the icon by its section', () => {
		expect(startName('/food')).toBe('Питание');
		expect(startName('/?tab=week')).toBe('Неделя');
		expect(startName('/')).toBe('Навыки');
		expect(startName('/memory')).toBe('Память');
		expect(startName(null)).toBe('1%');
	});
	it('links the manifest of the screen', () => {
		expect(manifestHref('/?tab=inbox')).toBe('/manifest.webmanifest?start=%2F%3Ftab%3Dinbox');
	});
});
