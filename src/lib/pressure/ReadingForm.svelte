<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { todayStr } from '../dates.js';
	import { readingError, slotOf, SLOT_LABEL, type Reading, type ReadingInput, type Slot } from '../pressure.js';

	/**
	 * A reading: the upper number, the lower, the pulse — the keyboard of digits, the next field taken by itself once
	 * a number is whole, «Записать» by Enter. Morning or evening is guessed by the clock and can be switched; the day
	 * and the time are today and now unless opened (minimal form, the rest folded).
	 */
	interface Props {
		/** editing a reading; without it — a new one */
		initial?: Reading;
		/** a new one for this day (the day sheet); otherwise today */
		date?: string;
		onsave: (r: ReadingInput) => Promise<string | null>;
		ondelete?: () => void;
	}
	let { initial, date, onsave, ondelete }: Props = $props();

	const pad = (n: number) => String(n).padStart(2, '0');
	const nowTime = () => {
		const d = new Date();
		return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
	};
	// svelte-ignore state_referenced_locally
	let sys = $state(initial ? String(initial.sys) : '');
	// svelte-ignore state_referenced_locally
	let dia = $state(initial ? String(initial.dia) : '');
	// svelte-ignore state_referenced_locally
	let pulse = $state(initial?.pulse ? String(initial.pulse) : '');
	// svelte-ignore state_referenced_locally
	let slot = $state<Slot>(initial?.slot ?? slotOf(nowTime()));
	// svelte-ignore state_referenced_locally
	let day = $state(initial?.date ?? date ?? '');
	// svelte-ignore state_referenced_locally
	let time = $state(initial?.time ?? '');
	// svelte-ignore state_referenced_locally
	let note = $state(initial?.note ?? '');
	/** not at rest (after effort, without five quiet minutes) — kept, shown grey, left out of the means */
	// svelte-ignore state_referenced_locally
	let invalid = $state(initial?.invalid ?? false);
	// svelte-ignore state_referenced_locally
	let more = $state(!!initial || !!date);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let diaEl = $state<HTMLInputElement>();
	let pulseEl = $state<HTMLInputElement>();
	let saveEl = $state<HTMLButtonElement>();

	const digits = (v: string) => v.replace(/\D/g, '').slice(0, 3);
	/** a number is whole: three digits, or two that cannot grow into a third (not starting with 1) */
	const whole = (v: string) => v.length === 3 || (v.length === 2 && v[0] !== '1');

	async function submit(e: Event) {
		e.preventDefault();
		const r = { sys: Number(sys), dia: Number(dia), pulse: pulse ? Number(pulse) : null };
		error = !sys || !dia ? 'Нужны оба числа: верхнее и нижнее' : readingError(r);
		if (error) return;
		const t = time || nowTime();
		busy = true;
		error = await onsave({ ...r, date: day || todayStr(), slot, time: t, note: note.trim() || null, invalid });
		busy = false;
		if (!error && !initial) {
			sys = dia = pulse = note = '';
			time = '';
			invalid = false;
		}
	}
</script>

<form onsubmit={submit} novalidate>
	<div class="seg" role="radiogroup" aria-label="Время дня">
		{#each ['morning', 'evening'] as const as s (s)}
			<button type="button" role="radio" aria-checked={slot === s} class:on={slot === s} onclick={() => (slot = s)}>{SLOT_LABEL[s][0].toUpperCase() + SLOT_LABEL[s].slice(1)}</button>
		{/each}
	</div>
	<div class="nums">
		<label><span>Верхнее</span><input inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="120" value={sys} oninput={(e) => ((sys = digits(e.currentTarget.value)), (e.currentTarget.value = sys), whole(sys) && diaEl?.focus())} /></label>
		<span class="slash" aria-hidden="true">/</span>
		<label><span>Нижнее</span><input bind:this={diaEl} inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="80" value={dia} oninput={(e) => ((dia = digits(e.currentTarget.value)), (e.currentTarget.value = dia), whole(dia) && pulseEl?.focus())} /></label>
		<label class="pulse"><span>Пульс</span><input bind:this={pulseEl} inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="—" value={pulse} oninput={(e) => ((pulse = digits(e.currentTarget.value)), (e.currentTarget.value = pulse), whole(pulse) && saveEl?.focus())} /></label>
	</div>
	{#if more}
		<div class="more">
			<label><span>День</span><input type="date" bind:value={day} max={todayStr()} /></label>
			<label><span>Время</span><input type="time" bind:value={time} placeholder="сейчас" onchange={() => time && (slot = slotOf(time))} /></label>
			<label class="wide"><span>Заметка к замеру</span><input bind:value={note} maxlength="500" placeholder="например: после лестницы" /></label>
			<label class="wide check"><input type="checkbox" bind:checked={invalid} /><span>Не в покое — после нагрузки или без 5 минут покоя. Точка серая, в средние не идёт.</span></label>
		</div>
	{/if}
	{#if error}<p class="err" role="alert">{error}</p>{/if}
	<div class="actions">
		<button class="primary" bind:this={saveEl} disabled={busy}><Check size={18} />{initial ? 'Сохранить' : 'Записать'}</button>
		{#if !more}<button type="button" class="plain" onclick={() => (more = true)}>Другой день, время, заметка, не в покое</button>{/if}
		{#if ondelete}<button type="button" class="icon danger" aria-label="Удалить замер" title="Удалить" onclick={ondelete}><Trash2 size={18} /></button>{/if}
	</div>
</form>

<style>
	form {
		display: grid;
		gap: 10px;
	}
	.seg {
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--bg);
	}
	.seg button {
		flex: 1;
		min-height: 34px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font-size: 14px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--surface);
		color: var(--text);
		font-weight: 700;
		box-shadow: 0 0 0 1px var(--line);
	}
	.nums {
		display: grid;
		grid-template-columns: 1fr auto 1fr 0.8fr;
		align-items: end;
		gap: 8px;
	}
	label {
		display: grid;
		gap: 3px;
		min-width: 0;
	}
	label span {
		font-size: 12px;
		color: var(--muted);
	}
	.nums input {
		width: 100%;
		box-sizing: border-box;
		height: 52px;
		padding: 0 8px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 26px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
	.nums .pulse input {
		font-size: 20px;
		font-weight: 600;
	}
	.slash {
		padding-bottom: 10px;
		font-size: 26px;
		color: var(--muted);
	}
	.more {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.more .wide {
		grid-column: 1 / -1;
	}
	.more input {
		box-sizing: border-box;
		width: 100%;
		min-height: 40px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.more .check {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}
	.more .check input {
		width: 22px;
		min-height: 22px;
		flex: none;
		margin: 0;
		padding: 0;
		accent-color: var(--text);
	}
	.more .check span {
		font-size: 13px;
		line-height: 1.35;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.primary {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 0 18px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
		cursor: pointer;
	}
	.plain {
		min-height: 40px;
		padding: 0 6px;
		border: none;
		background: none;
		color: var(--muted);
		font-size: 13px;
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}
	.icon {
		margin-left: auto;
		width: 44px;
		height: 44px;
		display: inline-grid;
		place-items: center;
		border: none;
		border-radius: 10px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.err {
		margin: 0;
		font-size: 14px;
		color: var(--text);
		font-weight: 600;
	}
</style>
