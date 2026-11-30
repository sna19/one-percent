import { Mark, mergeAttributes } from '@tiptap/core';
import { palette, paletteKeys, type PaletteKey } from './palette.js';

/**
 * Colours in notes (owner 30.11.2026: «редактор с форматированием и покраской»). A note keeps the colour's name,
 * never a CSS value: the text colours are the app's palette (no red — DECISIONS 2026-11-06) and follow the theme,
 * the markers are light and carry dark text in both themes.
 */
export const INKS = paletteKeys;
export const MARKERS = { yellow: '#f5d76e', green: '#b5e3a1', blue: '#a9d3f7', pink: '#f6b8d6', violet: '#cfc0f5' } as const;
export type MarkerKey = keyof typeof MARKERS;
export const MARKER_NAMES: Record<MarkerKey, string> = { yellow: 'жёлтый', green: 'зелёный', blue: 'голубой', pink: 'розовый', violet: 'сиреневый' };

export const isInk = (v: unknown): v is PaletteKey => typeof v === 'string' && v in palette;
/** a highlight mark's colour as the editor stores it — «var(--hl-green)»; anything else is the plain yellow one */
export function markerOf(v: unknown): MarkerKey {
	const m = typeof v === 'string' ? /^var\(--hl-([a-z]+)\)$/.exec(v) : null;
	return m && m[1] in MARKERS ? (m[1] as MarkerKey) : 'yellow';
}
export const markerValue = (k: MarkerKey) => `var(--hl-${k})`;

/** The text colour mark: <span data-ink="blue"> */
export const Ink = Mark.create({
	name: 'ink',
	addAttributes() {
		return {
			color: {
				default: null,
				parseHTML: (el) => el.getAttribute('data-ink'),
				renderHTML: (a) => (isInk(a.color) ? { 'data-ink': a.color, style: `color: var(--ink-${a.color})` } : {})
			}
		};
	},
	parseHTML() {
		return [{ tag: 'span[data-ink]' }];
	},
	renderHTML({ HTMLAttributes }) {
		return ['span', mergeAttributes(HTMLAttributes), 0];
	}
});
