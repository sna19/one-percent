<script lang="ts">
	import DoorOpen from '@lucide/svelte/icons/door-open';
	import Moon from '@lucide/svelte/icons/moon';
	import Segmented from '#lib/Segmented.svelte';
	import { NIGHT_TIPS, OUTING_PLACES, type DayScenario, type OutingPlace, type Scenario } from '#lib/plan.js';

	/**
	 * A day's scenario (Spec 015, step 4): «Выход» and «Ночная смена» — one tap on, one tap off; the day is not a
	 * failure. «Выход» takes lunch or dinner; the place gives its short list of what to choose. `tips` — the lists
	 * shown (the day's card); in «Неделя» only the switches.
	 */
	interface Props {
		scenario: DayScenario | null;
		busy?: boolean;
		tips?: boolean;
		onset: (v: { kind: Scenario | null; place?: OutingPlace | null; slot?: 'lunch' | 'dinner' }) => void;
	}
	let { scenario: sc, busy = false, tips = true, onset }: Props = $props();

	const SLOTS = [
		{ key: 'lunch', label: 'Обед' },
		{ key: 'dinner', label: 'Ужин' }
	] as const;
	const placeTips = $derived(OUTING_PLACES.find((p) => p.key === sc?.place)?.tips ?? null);
</script>

<div class="bar">
	<div class="chips">
		<button class="chip" aria-pressed={sc?.kind === 'outing'} disabled={busy} onclick={() => onset({ kind: sc?.kind === 'outing' ? null : 'outing' })}><DoorOpen size={16} />Выход</button>
		<button class="chip" aria-pressed={sc?.kind === 'night'} disabled={busy} onclick={() => onset({ kind: sc?.kind === 'night' ? null : 'night' })}><Moon size={16} />Ночная смена</button>
	</div>
	{#if sc?.kind === 'outing'}
		<Segmented bind:value={() => sc.place, (v) => onset({ kind: 'outing', place: v })} options={OUTING_PLACES} label="Куда" optional />
		<Segmented bind:value={() => sc.slot, (v) => v && onset({ kind: 'outing', slot: v })} options={SLOTS} label="Вместо приёма" />
		{#if tips}
			{#if placeTips}
				<ul class="tips">{#each placeTips as t (t)}<li>{t}</li>{/each}</ul>
			{:else}
				<p class="muted small">Выберите место — подскажу, что взять. День не считается срывом.</p>
			{/if}
		{/if}
	{:else if sc?.kind === 'night' && tips}
		<ul class="tips">{#each NIGHT_TIPS as t (t)}<li>{t}</li>{/each}</ul>
	{/if}
</div>

<style>
	.bar {
		display: grid;
		gap: 8px;
		margin: 6px 0 4px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-height: 34px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.chip[aria-pressed='true'] {
		border-color: var(--text);
		background: var(--text);
		color: var(--bg);
	}
	.chip:disabled {
		opacity: 0.5;
	}
	.tips {
		margin: 0;
		padding: 0 0 0 18px;
		font-size: 14px;
		display: grid;
		gap: 2px;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 13px;
		margin: 0;
	}
</style>
