<script lang="ts">
	import WeekMeter from '../WeekMeter.svelte';
	import { colorOf } from '../palette.js';
	import { press, type SkillItem, tapLabel } from './skins.js';
	import type { PracticeView } from '../types.js';

	/**
	 * «Сад»: each skill of the day is a plant in its bed — a seed in the soil, a sprout at the minimum, a flower in
	 * the category's colour at the norm, a second bud past it. It grows when marked and stays where it was planted:
	 * the beds keep the order of the day.
	 */
	interface Props {
		items: SkillItem[];
		disabled: boolean;
		onmark: (p: PracticeView) => void;
		onopen: (p: PracticeView) => void;
		onhold: (p: PracticeView) => void;
	}
	let { items, disabled, onmark, onopen, onhold }: Props = $props();
	const PETALS = [0, 60, 120, 180, 240, 300];
</script>

<ul class="garden">
	{#each items as it (it.p.id)}
		{@const c = colorOf(it.p.color)}
		<li class="bed lv{it.level}" style="--c-light:{c.light};--c-dark:{c.dark}">
			<button
				class="plant"
				aria-label={tapLabel(it, it.level)}
				aria-pressed={it.level > 0}
				use:press={{ tap: () => (it.auto || disabled ? onopen(it.p) : onmark(it.p)), hold: () => onhold(it.p) }}
			>
				<svg viewBox="0 0 80 92" aria-hidden="true">
					<ellipse class="soil" cx="40" cy="84" rx="30" ry="7" />
					<ellipse class="seed" cx="40" cy="78" rx="4" ry="3" />
					<g class="grow">
						<path class="stem" d="M40 80 C40 66 38 56 40 30" />
						<path class="leaf l1" d="M40 66 C30 64 26 56 26 52 C33 52 39 57 40 66Z" />
						<path class="leaf l2" d="M40 58 C50 56 54 48 54 44 C47 44 41 49 40 58Z" />
						<g class="bloom">
							{#each PETALS as a (a)}<ellipse class="petal" cx="40" cy="20" rx="6.5" ry="10" transform="rotate({a} 40 30)" />{/each}
							<circle class="heart" cx="40" cy="30" r="5.5" />
						</g>
						<g class="bud">
							<path class="stem" d="M40 52 C46 46 52 44 58 40" />
							<circle class="petal" cx="60" cy="38" r="5" />
							<circle class="heart" cx="60" cy="38" r="2" />
						</g>
					</g>
				</svg>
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
	.garden {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(98px, 1fr));
		gap: 6px 4px;
		margin: 0 0 8px;
		padding: 12px 8px 8px;
		list-style: none;
		border-radius: 16px;
		background: linear-gradient(to bottom, color-mix(in oklab, #7fb7e6 14%, var(--surface)), var(--surface) 70%);
		--soil: #8a6a4b;
		--leaf: #3f9b4f;
		--heart: #f2c14e;
	}
	@media (prefers-color-scheme: dark) {
		.garden {
			background: linear-gradient(to bottom, color-mix(in oklab, #2d4f7a 30%, var(--surface)), var(--surface) 70%);
			--soil: #6e5640;
			--leaf: #4cb862;
		}
	}
	.bed {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 0;
		--c: var(--c-light);
	}
	@media (prefers-color-scheme: dark) {
		.bed {
			--c: var(--c-dark);
		}
	}
	.plant {
		width: 84px;
		height: 96px;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-touch-callout: none;
		user-select: none;
	}
	.plant:focus-visible {
		outline: 2px solid var(--link);
		border-radius: 12px;
	}
	svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.soil {
		fill: var(--soil);
		opacity: 0.85;
	}
	.seed {
		fill: color-mix(in oklab, var(--soil) 60%, black);
		transition: opacity 0.3s;
	}
	.stem {
		fill: none;
		stroke: var(--leaf);
		stroke-width: 3;
		stroke-linecap: round;
	}
	.leaf {
		fill: var(--leaf);
	}
	.petal {
		fill: var(--c);
	}
	.heart {
		fill: var(--heart);
	}
	/* growth: every part is drawn; the level shows it, with a spring */
	.grow,
	.leaf,
	.bloom,
	.bud {
		transform-box: fill-box;
		transition:
			transform 0.5s cubic-bezier(0.3, 1.5, 0.5, 1),
			opacity 0.3s;
	}
	.grow {
		transform-origin: 50% 100%;
		transform: scaleY(0);
		opacity: 0;
	}
	.leaf {
		transform-origin: 100% 100%;
		transform: scale(0);
	}
	.l2 {
		transform-origin: 0% 100%;
	}
	.bloom {
		transform-origin: 50% 50%;
		transform: scale(0);
		opacity: 0;
	}
	.bud {
		transform-origin: 0% 100%;
		transform: scale(0);
		opacity: 0;
	}
	.lv1 .grow {
		transform: scaleY(0.55);
		opacity: 1;
	}
	.lv2 .grow,
	.lv3 .grow {
		transform: none;
		opacity: 1;
	}
	.lv1 .leaf,
	.lv2 .leaf,
	.lv3 .leaf {
		transform: none;
	}
	.lv2 .bloom,
	.lv3 .bloom,
	.lv3 .bud {
		transform: none;
		opacity: 1;
	}
	.lv1 .seed,
	.lv2 .seed,
	.lv3 .seed {
		opacity: 0;
	}
	.name {
		display: grid;
		justify-items: center;
		gap: 1px;
		width: 100%;
		min-height: 40px;
		padding: 2px 2px 4px;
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
		.grow,
		.leaf,
		.bloom,
		.bud {
			transition: none;
		}
	}
</style>
