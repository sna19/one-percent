/**
 * 2.1.2027 (owner): «Свернуть одним нажатием, а управлять и редактировать — двумя нажатиями. Так я смогу лучше
 * управлять экраном». One tap and two taps on the same thing: a single tap waits a moment to be sure it is not the
 * first of two. A tap on another thing settles the waiting one at once, as a single.
 */
export const TWO_TAPS_MS = 280;

export function tapper(ms = TWO_TAPS_MS) {
	let pending: { key: unknown; one: () => void; t: ReturnType<typeof setTimeout> } | null = null;
	return (key: unknown, one: () => void, two: () => void) => {
		if (pending && pending.key === key) {
			clearTimeout(pending.t);
			pending = null;
			two();
			return;
		}
		if (pending) {
			clearTimeout(pending.t);
			const was = pending.one;
			pending = null;
			was();
		}
		const t = setTimeout(() => {
			pending = null;
			one();
		}, ms);
		pending = { key, one, t };
	};
}
