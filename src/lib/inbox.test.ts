import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { appendTask, docToPlain, joinDoc, pinnedFirst, plainToDoc, splitDoc, splitTitle } from './inbox.js';
import { INKS, MARKERS, markerOf, markerValue, isInk } from './noteStyle.js';
import { palette } from './palette.js';
import { checklistStats, type NoteDoc } from './note.js';

describe('inbox text helpers (Spec 008)', () => {
	it('plain text ↔ note document, line by line', () => {
		expect(docToPlain(plainToDoc('  a\nb  \n'))).toBe('a\nb');
		expect(splitTitle(plainToDoc('\n Title \nline 2\nline 3'))).toEqual({ title: 'Title', rest: 'line 2\nline 3' });
	});
	it('appends a checklist item: joins a trailing checklist, else starts one; drops trailing empty paragraphs', () => {
		const a = appendTask(null, plainToDoc('first'));
		expect(a.content).toHaveLength(1);
		const b = appendTask(a, plainToDoc('second\nmore'));
		expect(b.content).toHaveLength(1);
		expect(checklistStats(b)).toEqual({ total: 2, checked: 0 });
		const withText: NoteDoc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'note' }] }, { type: 'paragraph' }] };
		const c = appendTask(withText, plainToDoc('x'));
		expect(c.content!.map((n) => n.type)).toEqual(['paragraph', 'taskList']);
	});
});

describe('an inbox item as a formatted note (30.11.2026)', () => {
	const bold = { type: 'text', text: 'важно', marks: [{ type: 'bold' }, { type: 'ink', attrs: { color: 'blue' } }] };
	const doc: NoteDoc = {
		type: 'doc',
		content: [
			{ type: 'paragraph' },
			{ type: 'paragraph', content: [{ type: 'text', text: ' Мысль ' }] },
			{ type: 'paragraph' },
			{ type: 'paragraph', content: [bold] },
			{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'пункт' }] }] }] },
			{ type: 'paragraph' }
		]
	};
	it('the thought is the first paragraph, the rest keeps its formatting; joined back it is the same', () => {
		const { title, rest } = splitDoc(doc);
		expect(title).toBe('Мысль');
		expect(rest!.content!.map((n) => n.type)).toEqual(['paragraph', 'bulletList']);
		expect(rest!.content![0].content![0]).toEqual(bold);
		expect(splitDoc(joinDoc(title, rest))).toEqual({ title, rest });
		expect(splitDoc(plainToDoc('one'))).toEqual({ title: 'one', rest: null });
		expect(splitDoc({ type: 'doc', content: [{ type: 'paragraph' }] })).toEqual({ title: '', rest: null });
		// a note that starts with a list has no thought line
		const list: NoteDoc = { type: 'doc', content: [doc.content![4]] };
		expect(splitDoc(list)).toEqual({ title: '', rest: list });
		expect(joinDoc(' ', null).content).toEqual([]);
	});
	it('sorted into a note as a checklist item with the formatting kept', () => {
		const out = appendTask(null, doc);
		const item = out.content![0].content![0];
		expect(item.content!.map((n) => n.type)).toEqual(['paragraph', 'paragraph', 'bulletList']);
		expect(item.content![1].content![0]).toEqual(bold);
		expect(docToPlain(out)).toBe('Мысль \nважно\nпункт');
	});
	it('colours are names: the palette for the text, five markers; the layout has a variable for each', () => {
		expect(isInk('blue')).toBe(true);
		expect(isInk('red; background: url(x)')).toBe(false);
		expect(markerOf(markerValue('green'))).toBe('green');
		expect(markerOf('url(x)')).toBe('yellow');
		expect(markerOf(undefined)).toBe('yellow');
		const css = readFileSync(new URL('../routes/+layout.svelte', import.meta.url), 'utf8');
		for (const k of INKS) for (const t of ['light', 'dark'] as const) expect(css, `${k} ${t}`).toContain(`--ink-${k}: ${palette[k][t]};`);
		for (const [k, v] of Object.entries(MARKERS)) expect(css, k).toContain(`--hl-${k}: ${v};`);
	});
});


describe('pinnedFirst (2.1.2027)', () => {
	it('puts the pinned on top, the last pinned first, and keeps the rest in order', () => {
		const list = [{ n: 1 }, { n: 2, pinnedAt: '2027-01-01T10:00:00Z' }, { n: 3 }, { n: 4, pinnedAt: '2027-01-02T10:00:00Z' }, { n: 5, pinnedAt: null }];
		expect(pinnedFirst(list).map((i) => i.n)).toEqual([4, 2, 1, 3, 5]);
	});
});
