<script lang="ts">
	import WeekMeter from '../WeekMeter.svelte';
	import { colorOf } from '../palette.js';
	import { press, type Level, type SkillItem, tapLabel } from './skins.js';
	import type { PracticeView } from '../types.js';

	/**
	 * «Ритм недели»: each skill with the seven days of its week — what was done, what was planned and missed, what
	 * is ahead. The day on screen is the big point: a tap marks it. The rhythm, not the single day, is in view — a
	 * fading skill shows as empty rings.
	 */
	interface Props {
		items: SkillItem[];
		/** the day on screen */
		day: string;
		disabled: boolean;
		onmark: (p: PracticeView) => void;
		onopen: (p: PracticeView) => void;
		onhold: (p: PracticeView) => void;
	}
	let { items, day, disabled, onmark, onopen, onhold }: Props = $props();
	const LETTERS = ['В', 'П', 'В', 'С', 'Ч', 'П', 'С'];
	const fill = (lv: Level) => (lv >= 2 ? 1 : lv === 1 ? 0.5 : 0);
</script>

{#snippet inner(c: number, r: number, f: number)}
	{#if f >= 1}<circle class="in" cx={c} cy={c} {r} />{:else if f > 0}<path class="in" d="M{c - r} {c} A{r} {r} 0 0 0 {c + r} {c} Z" />{/if}
{/snippet}

<div class="strip">
	<div class="head" aria-hidden="true">
		<span></span>
		<span class="days">{#each LETTERS as l, i (i)}<i class:on={items[0]?.week[i]?.date === day}>{l}</i>{/each}</span>
	</div>
	<ul>
		{#each items as it (it.p.id)}
			{@const c = colorOf(it.p.color)}
			<li style="--c-light:{c.light};--c-dark:{c.dark}">
				<button class="name" onclick={() => onopen(it.p)}>
					<span class="t">{it.p.title}</span>
					<small>{it.bonus ? 'бонус · ' : ''}{it.caption}</small>
				{#if it.weekly}<WeekMeter w={it.weekly} unit={it.p.unit} color={it.p.color} compact />{/if}
				</button>
				<span class="days">
					{#each it.week as w (w.date)}
						{#if w.date === day}
							<button
								class="dot big"
								class:planned={w.planned}
								aria-label={tapLabel(it, w.level)}
								aria-pressed={w.level > 0}
								use:press={{ tap: () => (it.auto || disabled ? onopen(it.p) : onmark(it.p)), hold: () => onhold(it.p) }}
								><svg viewBox="0 0 30 30" aria-hidden="true"><circle class="rim" cx="15" cy="15" r="12" />{@render inner(15, 12, fill(w.level))}{#if w.level === 3}<circle class="plus" cx="15" cy="15" r="14.5" />{/if}</svg></button
							>
						{:else}
							<span class="dot" class:planned={w.planned} class:ahead={w.date > day} title={w.date}
								><svg viewBox="0 0 16 16" aria-hidden="true"><circle class="rim" cx="8" cy="8" r="6" />{@render inner(8, 6, fill(w.level))}</svg></span
							>
						{/if}
					{/each}
				</span>
			</li>
		{/each}
	</ul>
	<p class="legend"><span class="k full"></span>норма <span class="k half"></span>минимум <span class="k ring"></span>было в плане</p>
</div>

<style>
	.strip {
		margin: 0 0 8px;
		padding: 6px 12px 8px;
		border-radius: 16px;
		background: var(--surface);
	}
	.head,
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px;
	}
	.head {
		min-height: 22px;
		font-size: 11px;
		color: var(--muted);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(7, 24px);
		justify-items: center;
		align-items: center;
	}
	.head i {
		font-style: normal;
	}
	.head i.on {
		color: var(--text);
		font-weight: 700;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		min-height: 52px;
		border-top: 1px solid var(--line);
		--c: var(--c-light);
	}
	@media (prefers-color-scheme: dark) {
		li {
			--c: var(--c-dark);
		}
	}
	.name {
		display: grid;
		gap: 1px;
		min-width: 0;
		padding: 6px 0;
		border: none;
		background: none;
		color: var(--text);
		text-align: left;
		cursor: pointer;
	}
	.t {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
		border-left: 3px solid var(--c);
		padding-left: 7px;
	}
	small {
		padding-left: 10px;
		font-size: 12px;
		color: var(--muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dot {
		display: inline-grid;
		width: 16px;
		height: 16px;
	}
	.dot svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.rim {
		fill: none;
		stroke: color-mix(in oklab, var(--text) 14%, transparent);
		stroke-width: 1.5;
		stroke-dasharray: 2 2.5;
	}
	.planned .rim {
		stroke: var(--c);
		stroke-dasharray: none;
	}
	.ahead.planned .rim {
		opacity: 0.45;
	}
	/* full at the norm, the lower half at the minimum */
	.in {
		fill: var(--c);
		animation: pop 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);
		transform-box: fill-box;
		transform-origin: 50% 50%;
	}
	@keyframes pop {
		from {
			transform: scale(0.4);
			opacity: 0;
		}
	}
	.big {
		width: 30px;
		height: 30px;
		margin: -7px;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-touch-callout: none;
		user-select: none;
	}
	.big .rim {
		stroke-width: 2.5;
		stroke-dasharray: none;
		stroke: color-mix(in oklab, var(--c) 45%, transparent);
	}
	.big.planned .rim {
		stroke: var(--c);
	}
	.plus {
		fill: none;
		stroke: var(--c);
		stroke-width: 1.5;
		opacity: 0.6;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 6px;
		margin: 8px 0 0;
		font-size: 11px;
		color: var(--muted);
	}
	.k {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-left: 6px;
		border-radius: 50%;
		background: var(--muted);
	}
	.k.half {
		background: linear-gradient(to top, var(--muted) 50%, transparent 50%);
		box-shadow: inset 0 0 0 1px var(--muted);
	}
	.k.ring {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--muted);
	}
	@media (prefers-reduced-motion: reduce) {
		.in {
			animation: none;
		}
	}
</style>
