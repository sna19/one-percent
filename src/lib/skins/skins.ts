import type { DateStr } from '../dates.js';
import type { PracticeView } from '../types.js';
import type { WeekProgress } from '../today.js';

/**
 * How the skills of the day are drawn (owner 8.12.2026: «текущий дизайн навыков — прямоугольники — отбивают желание
 * с аппликацией играться. Нужны другие визуализации, разные, чтобы не привыкать, но было эстетично»). Every view
 * keeps the one-touch rule: a tap on the picture is the mark (norm, again — clear), a long press — the dose and
 * the note, a tap on the name — the skill's card.
 */
export type Skin = 'garden' | 'rings' | 'sky' | 'strip' | 'zones' | 'classic';
export type SkinSetting = Skin | 'rotate';

export const SKINS: { value: SkinSetting; label: string; hint: string }[] = [
	{ value: 'rotate', label: 'Каждый день другой', hint: 'Сад, кольца, созвездие, ритм, карточки — по очереди' },
	{ value: 'garden', label: 'Сад', hint: 'Семечко → росток → цветок' },
	{ value: 'rings', label: 'Кольца', hint: 'Кольцо замыкается к норме' },
	{ value: 'sky', label: 'Созвездие', hint: 'Отмеченные зажигаются и соединяются' },
	{ value: 'strip', label: 'Ритм недели', hint: 'Семь точек недели у каждого навыка' },
	{ value: 'zones', label: 'Карточки', hint: 'Список с кубиком дня' },
	{ value: 'classic', label: 'Прежний', hint: 'Список с квадратиком' }
];

/** the views «каждый день другой» goes through, in this order */
export const ROTATION: Skin[] = ['garden', 'rings', 'sky', 'strip', 'zones'];

/** 11.12.2026: the order one tap on «Вид» goes through, on every tab (owner: «меняющую вид навыка по-порядку») */
export const SKIN_CYCLE: Skin[] = ['garden', 'rings', 'sky', 'strip', 'zones', 'classic'];
export const nextSkin = (s: Skin): Skin => SKIN_CYCLE[(SKIN_CYCLE.indexOf(s) + 1) % SKIN_CYCLE.length];
export const skinLabel = (s: SkinSetting) => SKINS.find((x) => x.value === s)?.label ?? s;

/** the view of a day: the chosen one, or the day's turn in the rotation (the same all day long, on every device) */
export function skinOf(setting: unknown, day: DateStr): Skin {
	if (typeof setting === 'string' && setting !== 'rotate' && SKINS.some((s) => s.value === setting)) return setting as Skin;
	const [y, m, d] = day.split('-').map(Number);
	const n = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
	return ROTATION[((n % ROTATION.length) + ROTATION.length) % ROTATION.length];
}

/** 0 nothing · 1 minimum · 2 norm · 3 over the norm */
export type Level = 0 | 1 | 2 | 3;
export const levelOf = (depth: number): Level => (depth > 1 ? 3 : depth >= 1 ? 2 : depth > 0 ? 1 : 0);

export interface SkillItem {
	p: PracticeView;
	level: Level;
	/** done without being planned */
	bonus: boolean;
	/** marked by the day note's checklist: no tap mark */
	auto: boolean;
	/** «15 мин», «5 из 15 мин», «мин 5 · норма 15 мин» */
	caption: string;
	/** 9.12.2026: a counter (water) — the share of the norm, so every glass shows; others go by the level */
	progress?: number;
	/** the week, Sunday first: the level and whether it was planned */
	week: { date: DateStr; level: Level; planned: boolean }[];
	/** 19.12.2026: the week's target and the week's sum (150 мин аэробики); absent — no target */
	weekly?: WeekProgress | null;
}

/** a small stable number of an id: the same jitter for a star every day */
export function hash(n: number, salt = 0): number {
	let x = (n * 2654435761 + salt * 40503) >>> 0;
	x ^= x >>> 15;
	x = Math.imul(x, 2246822519) >>> 0;
	x ^= x >>> 13;
	return (x >>> 0) / 4294967296;
}

/**
 * Tap — `tap`; held for 450 ms — `hold` (a short buzz). The click does not reach the card under it. The same on
 * every view, so the habit carries over.
 */
export function press(node: Element, opts: { tap: () => void; hold?: () => void }) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let held = false;
	const down = () => {
		held = false;
		clearTimeout(timer);
		if (!opts.hold) return;
		timer = setTimeout(() => {
			held = true;
			navigator.vibrate?.(10);
			opts.hold?.();
		}, 450);
	};
	const stop = () => clearTimeout(timer);
	const click = (e: Event) => {
		e.stopPropagation();
		clearTimeout(timer);
		if (held) return void (held = false);
		opts.tap();
	};
	const menu = (e: Event) => e.preventDefault();
	node.addEventListener('pointerdown', down);
	node.addEventListener('pointerup', stop);
	node.addEventListener('pointerleave', stop);
	node.addEventListener('pointercancel', stop);
	node.addEventListener('click', click);
	node.addEventListener('contextmenu', menu);
	return {
		update(o: typeof opts) {
			opts = o;
		},
		destroy() {
			clearTimeout(timer);
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointerup', stop);
			node.removeEventListener('pointerleave', stop);
			node.removeEventListener('pointercancel', stop);
			node.removeEventListener('click', click);
			node.removeEventListener('contextmenu', menu);
		}
	};
}

/** 9.12.2026: what a tap does, for the screen reader — a counter adds, any other skill toggles the norm */
export function tapLabel(it: Pick<SkillItem, 'p' | 'auto'>, level: Level): string {
	if (it.auto) return `${it.p.title}: по чеклисту — открыть`;
	if (it.p.tapStep) return `${it.p.title}: ещё ${it.p.tapStep} ${it.p.unit}`;
	return `${it.p.title}: ${level ? 'снять отметку' : 'отметить норму'}`;
}
