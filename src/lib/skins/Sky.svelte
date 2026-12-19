<script lang="ts">
	import WeekMeter from '../WeekMeter.svelte';
	import { colorOf } from '../palette.js';
	import { hash, press, type SkillItem, tapLabel } from './skins.js';
	import type { PracticeView } from '../types.js';

	/**
	 * «Созвездие»: the day's skills are stars on a night sky, each in its own place every day. Unmarked — a faint
	 * point; the minimum — a glow; the norm — a star with rays in its category's colour; past it — it twinkles. The
	 * lit ones join into the day's constellation.
	 */
	interface Props {
		items: SkillItem[];
		disabled: boolean;
		onmark: (p: PracticeView) => void;
		onopen: (p: PracticeView) => void;
		onhold: (p: PracticeView) => void;
	}
	let { items, disabled, onmark, onopen, onhold }: Props = $props();

	let width = $state(0);
	const COLS = $derived(width > 460 ? 4 : 3);
	const ROW = 104;
	const height = $derived(Math.max(1, Math.ceil(items.length / COLS)) * ROW + 16);
	const pos = $derived(
		items.map((it, i) => {
			const cw = width / COLS;
			const col = i % COLS;
			const row = Math.floor(i / COLS);
			// rows alternate their shift and each star wanders inside its cell — a sky, not a table
			const x = cw * (col + 0.5 + (row % 2 ? 0.12 : -0.12)) + (hash(it.p.id, 1) - 0.5) * cw * 0.3;
			const y = 8 + ROW * row + 34 + (hash(it.p.id, 2) - 0.5) * 22;
			return { x: Math.min(Math.max(x, 26), width - 26), y };
		})
	);
	const lit = $derived(items.map((it, i) => ({ it, ...pos[i] })).filter((s) => s.it.level > 0));
	const dust = $derived(
		Array.from({ length: Math.round((width * height) / 2600) }, (_, i) => ({ x: hash(i, 3) * width, y: hash(i, 4) * height, r: 0.4 + hash(i, 5) * 0.9, o: 0.2 + hash(i, 6) * 0.5 }))
	);
	const ray = (s: number) => `M0 ${-s} L${s * 0.22} ${-s * 0.22} L${s} 0 L${s * 0.22} ${s * 0.22} L0 ${s} L${-s * 0.22} ${s * 0.22} L${-s} 0 L${-s * 0.22} ${-s * 0.22}Z`;
</script>

<div class="sky" bind:clientWidth={width} style:height="{height}px">
	{#if width}
		<svg {width} {height} aria-hidden="true">
			<defs>
				<radialGradient id="glow">
					<stop offset="0" stop-color="white" stop-opacity="0.9" />
					<stop offset="0.35" stop-color="currentColor" stop-opacity="0.55" />
					<stop offset="1" stop-color="currentColor" stop-opacity="0" />
				</radialGradient>
			</defs>
			{#each dust as d, i (i)}<circle class="dust" cx={d.x} cy={d.y} r={d.r} opacity={d.o} />{/each}
			{#if lit.length > 1}
				<polyline class="line" points={lit.map((s) => `${s.x},${s.y}`).join(' ')} />
			{/if}
		</svg>
		{#each items as it, i (it.p.id)}
			{@const c = colorOf(it.p.color)}
			{@const at = pos[i]}
			<div class="star lv{it.level}" style:left="{at.x}px" style:top="{at.y}px" style:--c={c.dark}>
				<button
					class="hit"
					aria-label={tapLabel(it, it.level)}
					aria-pressed={it.level > 0}
					use:press={{ tap: () => (it.auto || disabled ? onopen(it.p) : onmark(it.p)), hold: () => onhold(it.p) }}
				>
					<svg viewBox="-30 -30 60 60" aria-hidden="true">
						<circle class="halo" r="28" fill="url(#glow)" />
						<path class="rays" d={ray(17)} />
						<circle class="core" r="3.2" />
					</svg>
				</button>
				<button class="name" onclick={() => onopen(it.p)}>{it.p.title}{#if it.bonus}<i> · бонус</i>{/if}</button>
				{#if it.weekly}<div class="wk"><WeekMeter w={it.weekly} unit={it.p.unit} color={it.p.color} compact /></div>{/if}
			</div>
		{/each}
	{/if}
</div>
{#if items.length}
	<p class="legend">{lit.filter((s) => s.it.level >= 2).length} из {items.filter((x) => !x.bonus).length} зажглись · тап по звезде — отметка</p>
{/if}

<style>
	.sky {
		position: relative;
		overflow: hidden;
		margin: 0 0 4px;
		border-radius: 18px;
		background:
			radial-gradient(ellipse at 80% 0%, rgb(120 110 220 / 0.35), transparent 60%),
			linear-gradient(to bottom, #0c1230, #1b2050 70%, #2a2b5e);
		color-scheme: dark;
	}
	.sky > svg {
		position: absolute;
		inset: 0;
	}
	.dust {
		fill: white;
	}
	.line {
		fill: none;
		stroke: rgb(255 255 255 / 0.35);
		stroke-width: 1.2;
		stroke-dasharray: 3 4;
	}
	.star {
		position: absolute;
		width: 0;
		height: 0;
	}
	.hit {
		position: absolute;
		left: -30px;
		top: -30px;
		width: 60px;
		height: 60px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--c);
		cursor: pointer;
		touch-action: manipulation;
		-webkit-touch-callout: none;
		user-select: none;
	}
	.hit:focus-visible {
		outline: 2px solid white;
	}
	.hit svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.halo,
	.rays,
	.core {
		transform-box: fill-box;
		transform-origin: 50% 50%;
		transition:
			transform 0.5s cubic-bezier(0.3, 1.6, 0.5, 1),
			opacity 0.4s;
	}
	.halo {
		opacity: 0;
		transform: scale(0.3);
	}
	.rays {
		fill: white;
		opacity: 0;
		transform: scale(0) rotate(-45deg);
	}
	.core {
		fill: white;
		opacity: 0.45;
		transform: scale(0.8);
	}
	.lv1 .halo {
		opacity: 0.6;
		transform: scale(0.55);
	}
	.lv1 .core {
		opacity: 0.9;
		transform: scale(1.1);
	}
	.lv2 .halo,
	.lv3 .halo {
		opacity: 1;
		transform: none;
	}
	.lv2 .rays,
	.lv3 .rays {
		opacity: 1;
		transform: none;
	}
	.lv2 .core,
	.lv3 .core {
		opacity: 1;
		transform: scale(1.2);
	}
	.lv3 .rays {
		animation: twinkle 2.4s ease-in-out infinite;
	}
	@keyframes twinkle {
		50% {
			transform: scale(1.18) rotate(12deg);
		}
	}
	/* 19.12.2026: the week's target under the star's name, in the sky's light inks */
	.wk {
		position: absolute;
		top: 56px;
		left: 0;
		width: 84px;
		transform: translateX(-50%);
		--wm-text: rgb(255 255 255 / 0.92);
		--wm-muted: rgb(255 255 255 / 0.6);
		--wm-track: rgb(255 255 255 / 0.16);
		--wm-tick: rgb(0 0 0 / 0.55);
		--wm-pace: #fff;
		--wm-rim: rgb(0 0 0 / 0.7);
		pointer-events: none;
	}
	.name {
		position: absolute;
		top: 24px;
		left: 0;
		transform: translateX(-50%);
		width: max-content;
		max-width: 110px;
		padding: 2px 4px;
		border: none;
		background: none;
		color: rgb(255 255 255 / 0.62);
		font-size: 12px;
		line-height: 1.15;
		text-align: center;
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	.lv2 .name,
	.lv3 .name {
		color: white;
		font-weight: 600;
	}
	.name i {
		font-style: normal;
		opacity: 0.7;
	}
	.legend {
		margin: 0 0 10px;
		font-size: 12px;
		color: var(--muted);
		text-align: center;
	}
	@media (prefers-reduced-motion: reduce) {
		.halo,
		.rays,
		.core {
			transition: none;
		}
		.lv3 .rays {
			animation: none;
		}
	}
</style>
