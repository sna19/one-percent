<script lang="ts">
	import { fmt, TAGS, type Nutrients, type Tag } from '#lib/food.js';

	/**
	 * A food's marks (owner 9.12.2026: «подсказки тех что богаты клетчаткой, белком и другими… слишком жирный, соленый
	 * или сладкий — красным»): red, filled — over the Israeli red-label limit; green, outlined — rich in it. The words
	 * say it, the colour only repeats them. With `per100` each mark shows its amount per 100 g (ml).
	 */
	interface Props {
		tags: Tag[];
		/** at most this many (the warnings come first); the rest as «+N» */
		limit?: number;
		per100?: Nutrients | null;
		unit?: 'g' | 'ml';
	}
	let { tags, limit = 99, per100 = null, unit = 'g' }: Props = $props();

	const shown = $derived(tags.slice(0, limit));
	const value = (t: Tag) => {
		const v = per100?.[TAGS[t].key];
		return v === null || v === undefined ? '' : `${fmt(v, v < 10 ? 1 : 0)} ${TAGS[t].unit}`;
	};
	const title = (t: Tag) => {
		const v = value(t);
		return `${TAGS[t].good ? 'Богато' : 'Много'}: ${TAGS[t].what}${v ? ` — ${v} на 100 ${unit === 'ml' ? 'мл' : 'г'}` : ''}`;
	};
</script>

{#if shown.length}
	<span class="tags">
		{#each shown as t (t)}
			<span class="tag" class:bad={!TAGS[t].good} title={title(t)}>{TAGS[t].label}{#if per100 && value(t)}<small class="num">{value(t)}</small>{/if}</span>
		{/each}
		{#if tags.length > shown.length}<span class="tag more" title={tags.slice(limit).map((t) => TAGS[t].label).join(', ')}>+{tags.length - shown.length}</span>{/if}
	</span>
{/if}

<style>
	.tags {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
		vertical-align: middle;
	}
	.tag {
		--c: color-mix(in srgb, var(--ink-green) 80%, var(--text));
		display: inline-flex;
		align-items: baseline;
		gap: 4px;
		padding: 1px 7px;
		border: 1px solid color-mix(in srgb, var(--ink-green) 55%, transparent);
		border-radius: 10px;
		color: var(--c);
		font-size: 11px;
		font-weight: 600;
		line-height: 16px;
		white-space: nowrap;
	}
	/* too much: filled red, so it reads apart from «rich in» even without the colour */
	.tag.bad {
		border-color: #d6453d;
		background: #d6453d;
		color: #fff;
	}
	.tag.more {
		border-color: var(--line);
		color: var(--muted);
	}
	small {
		font-size: 11px;
		font-weight: 400;
		opacity: 0.85;
	}
</style>
