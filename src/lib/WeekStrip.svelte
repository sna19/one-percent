<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Check from '@lucide/svelte/icons/check';
	import { addDays, type DateStr } from '#lib/dates.js';
	import { DAYS } from '#lib/today.js';

	/**
	 * A week as a row of days, Sunday to Saturday: a check where the day is done, its number where it is not, nothing
	 * to tap ahead of today. A tap shows that day; the arrows — the week before and after. Under it, how many of the
	 * week's days are done so far — consistency, not a streak: a missed day costs one day, not the whole run
	 * (decision 2026-11-06). The row is the screen's way between days.
	 */
	interface Props {
		days: { date: DateStr; done: boolean; title?: string }[];
		selected: DateStr;
		today: DateStr;
		onpick: (d: DateStr) => void;
		/** «записано» — what a done day is called in the count */
		doneWord: string;
		/** a line for when yesterday and today are both empty: the one gentle nudge */
		nudge?: string;
	}
	let { days, selected, today, onpick, doneWord, nudge }: Props = $props();

	const wd = (d: DateStr) => DAYS[new Date(`${d}T12:00:00Z`).getUTCDay()];
	const past = $derived(days.filter((d) => d.date <= today));
	const done = $derived(past.filter((d) => d.done).length);
	const isNow = $derived(days.some((d) => d.date === today));
	const yesterday = $derived(addDays(today, -1));
	/** «не пропускай дважды»: yesterday empty, today still empty */
	const twice = $derived(isNow && selected === today && !days.find((d) => d.date === today)?.done && days.find((d) => d.date === yesterday)?.done === false);
	/** the same weekday a week away, never past today */
	const move = (n: number) => {
		const d = addDays(selected, n);
		onpick(d > today ? today : d);
	};
</script>

<div class="strip">
	<button class="arrow" onclick={() => move(-7)} aria-label="Предыдущая неделя"><ChevronLeft size={20} /></button>
	<ol class="days">
		{#each days as d (d.date)}
			{@const ahead = d.date > today}
			<li>
				<button
					class="day"
					class:sel={d.date === selected}
					class:now={d.date === today}
					disabled={ahead}
					onclick={() => onpick(d.date)}
					aria-current={d.date === selected ? 'date' : undefined}
					aria-label="{wd(d.date)}, {Number(d.date.slice(8))}{d.date === today ? ', сегодня' : ''}: {ahead ? 'впереди' : d.done ? doneWord : 'пусто'}{d.title ? `, ${d.title}` : ''}"
					title={d.title}
				>
					<span class="wd">{wd(d.date)}</span>
					<span class="mark" class:done={d.done}>{#if d.done}<Check size={18} strokeWidth={3} />{:else}{Number(d.date.slice(8))}{/if}</span>
				</button>
			</li>
		{/each}
	</ol>
	<button class="arrow" onclick={() => move(7)} disabled={isNow} aria-label="Следующая неделя"><ChevronRight size={20} /></button>
</div>
<p class="tally">
	{#if twice && nudge}<span>{nudge}</span>
	{:else}<span>{doneWord[0].toUpperCase() + doneWord.slice(1)} <b class="num">{done}</b> из {past.length} {past.length === 1 ? 'дня' : 'дней'}{isNow ? ' этой недели' : ''}</span>{/if}
	{#if selected !== today}<button class="link" onclick={() => onpick(today)}>Сегодня</button>{/if}
</p>

<style>
	.strip {
		display: flex;
		align-items: center;
		gap: 2px;
		padding: 2px 0 0;
	}
	.arrow {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 44px;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.arrow:disabled {
		opacity: 0.3;
		cursor: default;
	}
	.days {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.day {
		display: grid;
		justify-items: center;
		gap: 3px;
		width: 100%;
		padding: 4px 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.day:disabled {
		cursor: default;
		opacity: 0.45;
	}
	.wd {
		position: relative;
		font-size: 12px;
		color: var(--muted);
	}
	.now .wd::before {
		content: '';
		position: absolute;
		top: -5px;
		left: 50%;
		width: 4px;
		height: 4px;
		margin-left: -2px;
		border-radius: 50%;
		background: currentColor;
	}
	.sel .wd {
		color: var(--text);
		font-weight: 700;
	}
	.mark {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border: 2px solid var(--line);
		border-radius: 50%;
		font-size: 13px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.mark.done {
		border-color: var(--text);
		background: var(--text);
		color: var(--bg);
	}
	.sel .mark {
		box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--link);
	}
	.tally {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: 32px;
		margin: 0;
		padding: 0 8px;
		font-size: 13px;
		color: var(--muted);
	}
	.tally b {
		color: var(--text);
	}
	.link {
		flex: none;
		min-height: 32px;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		cursor: pointer;
	}
</style>
