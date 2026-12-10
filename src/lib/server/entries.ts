import { and, count, eq, gte, sql } from 'drizzle-orm';
import type { Db } from './db.js';
import { entries, practices } from './schema.js';

/**
 * Records the amount for a practice on a date. One entry per practice per day:
 * a repeated mark (e.g. replayed from the offline queue) updates it, never duplicates.
 */
export function setEntry(db: Db, practiceId: number, date: string, amount: number) {
	const now = new Date().toISOString();
	db.insert(entries)
		.values({ practiceId, date, amount, updatedAt: now })
		.onConflictDoUpdate({
			target: [entries.practiceId, entries.date],
			set: { amount: sql`excluded.amount`, updatedAt: now }
		})
		.run();
}

/**
 * 10.12.2026 — repetitions so far: days with at least the minimum. Research: a habit becomes automatic after about
 * 66 repetitions on average (Lally 2010; 18–254 between people; Singh 2024: median 59–66 days).
 */
export function repetitions(db: Db, practiceId: number): number {
	const [r] = db
		.select({ n: count() })
		.from(entries)
		.innerJoin(practices, eq(practices.id, entries.practiceId))
		.where(and(eq(entries.practiceId, practiceId), gte(entries.amount, practices.minDose)))
		.all();
	return r?.n ?? 0;
}
