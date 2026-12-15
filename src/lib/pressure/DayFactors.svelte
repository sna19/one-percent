<script lang="ts">
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Check from '@lucide/svelte/icons/check';
	import { valueLabel, type Factor } from '../pressure.js';

	/**
	 * What the day was like — the factors from the settings, each by its kind: a number with − / + (or typed), a scale
	 * of named levels, «было» for yes/no. Saved at once. Unset is not zero: «—» means not noted (for yes/no — «не было»).
	 */
	interface Props {
		factors: Factor[];
		/** factorId → the day's value */
		values: Map<number, number>;
		note: string | null;
		onchange: (patch: { values?: Record<number, number | null>; note?: string | null }) => void;
		/** where an unset number starts: the last weighing for the shared weight */
		start?: Map<number, number>;
		/** the factors set by «Питание» this day (the salt above the limit): shown, not tapped off */
		auto?: Set<number>;
	}
	let { factors, values, note, onchange, start, auto }: Props = $props();
	// svelte-ignore state_referenced_locally
	let text = $state(note ?? '');
	$effect(() => {
		text = note ?? '';
	});
	/** on the step, inside the range; tenths kept clean (85.3, not 85.30000000000001) */
	const round = (f: Factor, v: number) => Math.min(f.max, Math.max(f.min, +(Math.round((v - f.min) / f.step) * f.step + f.min).toFixed(6)));
	/** from «—» the first step goes to a usual value: the last one known (the weight), one above the floor, or just above a «less is worse» threshold */
	const startUp = (f: Factor) => round(f, start?.get(f.id) ?? (f.direction === 'below' ? f.threshold + 1 : f.min + f.step));
	const startDown = (f: Factor) => round(f, start?.get(f.id) ?? (f.direction === 'below' ? f.threshold : f.min));
	const set = (f: Factor, v: number | null) => onchange({ values: { [f.id]: v } });
	const any = $derived(factors.some((f) => values.has(f.id) && !auto?.has(f.id)));
	function typed(f: Factor, raw: string) {
		const t = raw.trim().replace(',', '.');
		if (!t) return set(f, null);
		const v = Number(t);
		if (Number.isFinite(v)) set(f, round(f, v));
	}
</script>

<div class="rows">
	{#each factors as f (f.id)}
		{@const v = values.get(f.id)}
		<div class="row" class:wide={f.kind === 'scale'}>
			<span class="lb">{f.name}</span>
			{#if f.kind === 'number'}
				<span class="stepper">
					<button aria-label="{f.name}: меньше" disabled={v !== undefined && v <= f.min} onclick={() => set(f, v === undefined ? startDown(f) : round(f, v - f.step))}><Minus size={16} /></button>
					<input
						class:unset={v === undefined}
						inputmode="decimal"
						aria-label={f.name}
						value={v === undefined ? '' : String(v).replace('.', ',')}
						placeholder="—"
						onchange={(e) => typed(f, e.currentTarget.value)}
					/>
					<button aria-label="{f.name}: больше" disabled={v !== undefined && v >= f.max} onclick={() => set(f, v === undefined ? startUp(f) : round(f, v + f.step))}><Plus size={16} /></button>
					<span class="unit">{f.unit}</span>
				</span>
			{:else if f.kind === 'scale'}
				<span class="seg" role="radiogroup" aria-label={f.name}>
					{#each f.levels ?? [] as l, i (i)}
						<button role="radio" aria-checked={v === i} class:on={v === i} onclick={() => set(f, v === i ? null : i)}>{l}</button>
					{/each}
				</span>
			{:else if auto?.has(f.id)}
				<span class="yes on auto"><Check size={16} />было · по «Питанию»</span>
			{:else}
				<button class="yes" class:on={v === 1} aria-pressed={v === 1} onclick={() => set(f, v === 1 ? null : 1)}>{#if v === 1}<Check size={16} />{/if}{v === 1 ? valueLabel(f, 1) : 'не было'}</button>
			{/if}
		</div>
	{/each}
	<input class="note" bind:value={text} maxlength="500" placeholder="Что ещё было: тренировка, солёное, лекарство…" aria-label="Заметка о дне" onchange={() => onchange({ note: text.trim() || null })} />
	{#if any}
		<button class="clear" onclick={() => onchange({ values: Object.fromEntries(factors.map((f) => [f.id, null])) })}>Очистить отметки</button>
	{/if}
</div>

<style>
	.rows {
		display: grid;
		gap: 6px;
	}
	.rows > * {
		min-width: 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 6px 8px;
		min-height: 44px;
	}
	.lb {
		color: var(--text);
	}
	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.stepper button {
		width: 40px;
		height: 40px;
		display: inline-grid;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: none;
		cursor: pointer;
	}
	.stepper button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.stepper input {
		width: 52px;
		height: 38px;
		box-sizing: border-box;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 17px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
	.stepper input.unset::placeholder {
		color: var(--muted);
		font-weight: 400;
	}
	.unit {
		min-width: 2.5em;
		font-size: 13px;
		color: var(--muted);
	}
	.row.wide {
		padding-bottom: 4px;
	}
	.seg {
		flex: 1 1 100%;
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--bg);
	}
	.seg button {
		flex: 1;
		min-width: 0;
		min-height: 36px;
		padding: 0 4px;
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
	.yes {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: none;
		color: var(--muted);
		font-size: 14px;
		cursor: pointer;
	}
	.yes.on {
		border-color: var(--text);
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
	.yes.auto {
		cursor: default;
	}
	.note {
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
	.clear {
		justify-self: start;
		min-height: 32px;
		padding: 0;
		border: none;
		background: none;
		color: var(--muted);
		font-size: 13px;
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}
</style>
