import { describe, expect, it } from 'vitest';
import { openDb } from './db.js';
import { addWord, deleteWord, memoryOf, updateWord } from './memory.js';
import { addDays } from '../dates.js';

const T = '2026-03-10';

describe('memory: lost words', () => {
	it('a word written, then found in three languages; emptied — back to «найти»', () => {
		const { db } = openDb(':memory:');
		const id = addWord(db, { date: T, text: '  штука, которой открывают консервы ', lang: 'he', situation: 'talk' });
		let m = memoryOf(db, T);
		expect(m.open).toHaveLength(1);
		expect(m.open[0]).toMatchObject({ text: 'штука, которой открывают консервы', lang: 'he', situation: 'talk', foundAt: null });
		updateWord(db, id, { he: 'פותחן', en: 'can opener', ru: 'открывашка', phrase: 'Подай открывашку' });
		m = memoryOf(db, T);
		expect(m.open).toEqual([]);
		expect(m.found[0]).toMatchObject({ he: 'פותחן', en: 'can opener', ru: 'открывашка' });
		const first = m.found[0].foundAt;
		updateWord(db, id, { ru: 'консервный нож' });
		expect(memoryOf(db, T).found[0].foundAt).toBe(first);
		updateWord(db, id, { he: '', en: ' ', ru: null });
		expect(memoryOf(db, T).open[0].foundAt).toBeNull();
		deleteWord(db, id);
		expect(memoryOf(db, T).open).toEqual([]);
	});

	it('wrong input is refused, a strange situation is dropped', () => {
		const { db } = openDb(':memory:');
		expect(() => addWord(db, { date: T, text: ' ', lang: 'he' })).toThrow();
		expect(() => addWord(db, { date: T, text: 'x', lang: 'fr' })).toThrow();
		expect(() => addWord(db, { date: 'вчера', text: 'x', lang: 'en' })).toThrow();
		expect(() => addWord(db, { date: T, text: 'x'.repeat(100_001), lang: 'en' })).toThrow();
		const id = addWord(db, { date: T, text: 'x', lang: 'en', situation: 'party' });
		expect(memoryOf(db, T).open[0].situation).toBeNull();
		expect(() => updateWord(db, id, { he: 'x'.repeat(81) })).toThrow();
		expect(() => updateWord(db, 999, { he: 'x' })).toThrow();
		expect(() => deleteWord(db, 999)).toThrow();
	});

	it('the week counts the last 7 days by language', () => {
		const { db } = openDb(':memory:');
		addWord(db, { date: T, text: 'a', lang: 'he' });
		addWord(db, { date: addDays(T, -6), text: 'b', lang: 'he' });
		addWord(db, { date: addDays(T, -3), text: 'c', lang: 'en' });
		addWord(db, { date: addDays(T, -7), text: 'd', lang: 'ru' });
		expect(memoryOf(db, T).week).toEqual({ total: 3, by: { he: 2, en: 1, ru: 0 } });
	});

	it('29.12.2026: a teaching, a question, a behaviour — formatted text, marked «проработано», not counted as words', () => {
		const { db } = openDb(':memory:');
		const doc = {
			type: 'doc',
			content: [
				{ type: 'paragraph', content: [{ type: 'text', text: 'Сначала выслушать' }] },
				{ type: 'paragraph', content: [{ type: 'text', text: 'потом отвечать', marks: [{ type: 'bold' }] }] }
			]
		};
		const id = addWord(db, { kind: 'teaching', date: T, text: doc });
		let m = memoryOf(db, T);
		expect(m.open[0]).toMatchObject({ kind: 'teaching', lang: 'ru', plain: 'Сначала выслушать\nпотом отвечать' });
		expect(m.open[0].doc).toEqual(doc);
		expect(m.week.total).toBe(0);
		// words do not make it «done»; the mark does, and it can be taken back
		updateWord(db, id, { done: true });
		m = memoryOf(db, T);
		expect(m.open).toEqual([]);
		expect(m.found[0].kind).toBe('teaching');
		updateWord(db, id, { text: doc, situation: 'talk' });
		expect(memoryOf(db, T).found).toHaveLength(1);
		updateWord(db, id, { done: false });
		expect(memoryOf(db, T).open).toHaveLength(1);
		// a word without a language is refused, another record does not need one; an empty note is refused
		expect(() => addWord(db, { kind: 'word', date: T, text: 'x' })).toThrow();
		expect(() => addWord(db, { kind: 'question', date: T, text: { type: 'doc', content: [{ type: 'paragraph' }] } })).toThrow();
		const q = addWord(db, { kind: 'question', date: T, text: 'Почему я откладываю?' });
		expect(memoryOf(db, T).open.find((w) => w.id === q)).toMatchObject({ kind: 'question', text: 'Почему я откладываю?' });
		// an unknown kind is a word
		const odd = addWord(db, { kind: 'poem', date: T, text: 'y', lang: 'en' });
		expect(memoryOf(db, T).open.find((w) => w.id === odd)!.kind).toBe('word');
	});
});
