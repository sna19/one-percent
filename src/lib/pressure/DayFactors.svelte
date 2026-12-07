<script lang="ts">
	import Coffee from '@lucide/svelte/icons/coffee';
	import Zap from '@lucide/svelte/icons/zap';
	import Moon from '@lucide/svelte/icons/moon';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { STRESS_LABEL, type BpDay } from '../pressure.js';

	/**
	 * What the day was like (owner: «сколько кофе выпил, переволновался, сколько спал»): each a tap, saved at once.
	 * Unset is not zero: «—» means not noted, and such a day does not count in «Что влияет».
	 */
	interface Props {
		day: BpDay | undefined;
		onchange: (patch: Partial<Omit<BpDay, 'date'>>) => void;
	}
	let { day, onchange }: Props = $props();
	const coffee = $derived(day?.coffee ?? null);
	const stress = $derived(day?.stress ?? null);
	const sleep = $derived(day?.sleep ?? null);
	const hours = (h: number) => `${String(h).replace('.', ',')} ч`;
	// svelte-ignore state_referenced_locally
	let note = $state(day?.note ?? '');
	$effect(() => {
		note = day?.note ?? '';
	});
</script>

<div class="rows">
	<div class="row">
		<span class="lb"><Coffee size={17} />Кофе</span>
		<span class="stepper">
			<button aria-label="Кофе: меньше" disabled={coffee === 0} onclick={() => onchange({ coffee: coffee === null ? 0 : coffee - 1 })}><Minus size={16} /></button>
			<b class:unset={coffee === null}>{coffee === null ? '—' : coffee}</b>
			<button aria-label="Кофе: больше" disabled={coffee !== null && coffee >= 20} onclick={() => onchange({ coffee: (coffee ?? 0) + 1 })}><Plus size={16} /></button>
		</span>
	</div>
	<div class="row">
		<span class="lb"><Zap size={17} />Волнение</span>
		<span class="seg" role="radiogroup" aria-label="Волнение">
			{#each STRESS_LABEL as s, i (s)}
				<button role="radio" aria-checked={stress === i} class:on={stress === i} onclick={() => onchange({ stress: stress === i ? null : i })}>{s}</button>
			{/each}
		</span>
	</div>
	<div class="row">
		<span class="lb"><Moon size={17} />Сон</span>
		<span class="stepper">
			<button aria-label="Сон: меньше" disabled={sleep !== null && sleep <= 0} onclick={() => onchange({ sleep: sleep === null ? 6.5 : sleep - 0.5 })}><Minus size={16} /></button>
			<b class:unset={sleep === null}>{sleep === null ? '—' : hours(sleep)}</b>
			<button aria-label="Сон: больше" disabled={sleep !== null && sleep >= 16} onclick={() => onchange({ sleep: sleep === null ? 7 : sleep + 0.5 })}><Plus size={16} /></button>
		</span>
	</div>
	<input class="note" bind:value={note} maxlength="500" placeholder="Что ещё было: тренировка, солёное, лекарство…" aria-label="Заметка о дне" onchange={() => onchange({ note: note.trim() || null })} />
	{#if coffee !== null || stress !== null || sleep !== null}
		<button class="clear" onclick={() => onchange({ coffee: null, stress: null, sleep: null })}>Очистить отметки</button>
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
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--text);
	}
	.lb :global(svg) {
		color: var(--muted);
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
	.stepper b {
		min-width: 46px;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	b.unset {
		color: var(--muted);
		font-weight: 400;
	}
	.seg {
		flex: 1 1 210px;
		max-width: 260px;
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--bg);
	}
	.seg button {
		flex: 1;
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
