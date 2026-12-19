<script lang="ts">
	import WeekMeter from '../WeekMeter.svelte';
	import GoalImage from '../GoalImage.svelte';
	import { colorOf } from '../palette.js';
	import { press, type SkillItem, tapLabel } from './skins.js';
	import type { PracticeView } from '../types.js';

	/**
	 * «Кольца»: a ring for each skill in its category's colour, around the goal's picture. Half closed at the minimum,
	 * closed at the norm, with a thin outer ring past it. On top — the day's ring of all the planned skills.
	 */
	interface Props {
		items: SkillItem[];
		disabled: boolean;
		onmark: (p: PracticeView) => void;
		onopen: (p: PracticeView) => void;
		onhold: (p: PracticeView) => void;
	}
	let { items, disabled, onmark, onopen, onhold }: Props = $props();
	const R = 34;
	const L = 2 * Math.PI * R;
	const share = (lv: number) => (lv >= 2 ? 1 : lv === 1 ? 0.5 : 0);
	const planned = $derived(items.filter((x) => !x.bonus));
	const dayShare = $derived(planned.length ? planned.reduce((n, x) => n + share(x.level), 0) / planned.length : 0);
	const done = $derived(planned.filter((x) => x.level >= 2).length);
</script>

{#if planned.length > 1}
	<div class="day" role="img" aria-label="День: {done} из {planned.length} навыков на норме">
		<svg viewBox="0 0 120 120">
			<circle class="dtrack" cx="60" cy="60" r="50" />
			<circle class="dfill" cx="60" cy="60" r="50" style:stroke-dasharray="{2 * Math.PI * 50}" style:stroke-dashoffset="{2 * Math.PI * 50 * (1 - dayShare)}" />
		</svg>
		<span class="dn"><b>{done}</b><small>из {planned.length}</small></span>
	</div>
{/if}
<ul class="rings">
	{#each items as it (it.p.id)}
		{@const c = colorOf(it.p.color)}
		<li style="--c-light:{c.light};--c-dark:{c.dark}" class:full={it.level >= 2}>
			<button
				class="ring"
				aria-label={tapLabel(it, it.level)}
				aria-pressed={it.level > 0}
				use:press={{ tap: () => (it.auto || disabled ? onopen(it.p) : onmark(it.p)), hold: () => onhold(it.p) }}
			>
				<svg viewBox="0 0 88 88" aria-hidden="true">
					<circle class="track" cx="44" cy="44" r={R} />
					<circle class="fill" cx="44" cy="44" r={R} style:stroke-dasharray={L} style:stroke-dashoffset={L * (1 - (it.progress ?? share(it.level)))} />
					{#if it.level === 3}<circle class="over" cx="44" cy="44" r="42" />{/if}
				</svg>
				<span class="mid"><GoalImage kind={it.p.goalImageKind ?? 'text'} value={it.p.goalImageValue ?? ''} color={it.p.color} title={it.p.goalTitle} size={34} soft={it.level < 2} /></span>
			</button>
			<button class="name" onclick={() => onopen(it.p)}>
				<span class="t">{it.p.title}</span>
				<small>{it.bonus ? 'бонус · ' : ''}{it.caption}</small>
				{#if it.weekly}<WeekMeter w={it.weekly} unit={it.p.unit} color={it.p.color} compact />{/if}
			</button>
		</li>
	{/each}
</ul>

<style>
	.day {
		position: relative;
		width: 112px;
		height: 112px;
		margin: 4px auto 10px;
	}
	.day svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	.dtrack {
		fill: none;
		stroke: color-mix(in oklab, var(--text) 9%, transparent);
		stroke-width: 10;
	}
	.dfill {
		fill: none;
		stroke: var(--text);
		stroke-width: 10;
		stroke-linecap: round;
		transition: stroke-dashoffset 0.6s cubic-bezier(0.3, 1.2, 0.5, 1);
	}
	.dn {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		line-height: 1.1;
	}
	.dn b {
		font-size: 30px;
	}
	.dn small {
		font-size: 12px;
		color: var(--muted);
	}
	.rings {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
		gap: 10px 6px;
		margin: 0 0 8px;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 0;
		--c: var(--c-light);
	}
	@media (prefers-color-scheme: dark) {
		li {
			--c: var(--c-dark);
		}
	}
	.ring {
		position: relative;
		width: 88px;
		height: 88px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: none;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-touch-callout: none;
		user-select: none;
	}
	.ring:focus-visible {
		outline: 2px solid var(--link);
	}
	.ring svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
		overflow: visible;
	}
	.track {
		fill: none;
		stroke: color-mix(in oklab, var(--c) 18%, transparent);
		stroke-width: 9;
	}
	.fill {
		fill: none;
		stroke: var(--c);
		stroke-width: 9;
		stroke-linecap: round;
		transition: stroke-dashoffset 0.55s cubic-bezier(0.3, 1.3, 0.5, 1);
	}
	.over {
		fill: none;
		stroke: var(--c);
		stroke-width: 2;
		opacity: 0.6;
	}
	.mid {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		transition: transform 0.3s;
	}
	.full .mid {
		transform: scale(1.08);
	}
	.name {
		display: grid;
		justify-items: center;
		gap: 1px;
		width: 100%;
		min-height: 40px;
		padding: 4px 2px;
		border: none;
		background: none;
		color: var(--text);
		text-align: center;
		cursor: pointer;
	}
	.t {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-size: 13px;
		font-weight: 600;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	small {
		font-size: 11px;
		color: var(--muted);
	}
	@media (prefers-reduced-motion: reduce) {
		.fill,
		.dfill {
			transition: none;
		}
	}
</style>
