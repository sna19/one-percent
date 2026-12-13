<script lang="ts">
	import Tags from '@lucide/svelte/icons/tags';
	import { slide } from 'svelte/transition';
	import { appNum } from '#lib/appSettings.svelte.js';
	import { LINE, LINE_GROUPS, RED_LINES, reasonOf, STOP, type FoodTag, type LineGroup } from '#lib/redlines.js';

	/**
	 * The red lines of a food (Spec 014, step 2): ⛔ and a short reason by a tap — never red, never a ban; the food is
	 * written as always. `compact` — one quiet ⛔ for a row of a list (groups A–C only: a limit is not a warning there).
	 * The full view — each line, its reason on a tap, a limit of group D as «по лимиту»; with `ref` the owner can put a
	 * tag on the food or take it off (the name finds most, not all).
	 */
	interface Props {
		lines: FoodTag[];
		compact?: boolean;
		/** the food, to change its tags by hand */
		ref?: string | null;
		onchange?: (lines: FoodTag[]) => void;
	}
	let { lines, compact = false, ref = null, onchange }: Props = $props();

	const warn = $derived(lines.filter((t) => LINE[t] && LINE[t]!.group !== 'D'));
	let open = $state<FoodTag | null>(null);
	const num = (k: string) => appNum(k);

	// ── by hand ──
	let editing = $state(false);
	let tags = $state<FoodTag[]>([]);
	let busy = $state(false);
	let error = $state<string | null>(null);
	async function edit() {
		if (editing) {
			editing = false;
			return;
		}
		error = null;
		const r = await fetch(`/api/food/tags?ref=${encodeURIComponent(ref!)}`).catch(() => undefined);
		if (!r?.ok) {
			error = 'Метки не загрузились: нет связи';
			return;
		}
		tags = (await r.json()).tags;
		editing = true;
	}
	async function toggle(tag: FoodTag) {
		if (busy) return;
		busy = true;
		const on = !tags.includes(tag);
		const r = await fetch('/api/food/tags', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref, tag, on }) }).catch(() => undefined);
		busy = false;
		if (!r?.ok) {
			error = r ? ((await r.json().catch(() => null))?.message ?? 'Не сохранилось') : 'Нет связи';
			return;
		}
		const v = await r.json();
		tags = v.tags;
		onchange?.(v.lines);
	}
	const GROUPS = Object.keys(LINE_GROUPS) as LineGroup[];
</script>

{#if compact}
	{#if warn.length}
		<span class="mini" title={warn.map((t) => LINE[t]!.title).join(', ')} aria-label={`Красная линия: ${warn.map((t) => LINE[t]!.title).join(', ')}`}>{STOP}</span>
	{/if}
{:else}
	{#if lines.length || ref}
		<div class="rl">
				<div class="chips">
					{#each lines as t (t)}
						{@const l = LINE[t]!}
						<button class="chip" class:limit={l.group === 'D'} aria-expanded={open === t} onclick={() => (open = open === t ? null : t)}>
							{#if l.group === 'D'}<span class="lim">по лимиту</span>{:else}<span class="stop" aria-hidden="true">{STOP}</span>{/if}
							{l.title}
						</button>
					{/each}
					{#if ref}
						<button class="icon" class:on={editing} onclick={edit} aria-label="Метки продукта" aria-expanded={editing} title="Метки продукта"><Tags size={18} /></button>
					{/if}
				</div>
			{#if open && LINE[open]}
				<p class="why" transition:slide={{ duration: 150 }}>{reasonOf(LINE[open]!, num)} <span class="muted">Записать можно: это напоминание, а не запрет.</span></p>
			{/if}
			{#if error}<p class="err" role="alert">{error}</p>{/if}
			{#if editing}
				<div class="edit" transition:slide={{ duration: 150 }}>
					<p class="muted">Метки находятся по названию. Если ошиблись — поправьте: метка запомнится для этого продукта.</p>
					{#each GROUPS as g (g)}
						<fieldset>
							<legend>{g} · {LINE_GROUPS[g]}</legend>
							{#each RED_LINES.filter((l) => l.group === g) as l (l.tag)}
								<label>
									<input type="checkbox" checked={tags.includes(l.tag)} disabled={busy} onchange={() => toggle(l.tag)} />
									<span>{l.title}</span>
									{#if tags.includes(l.tag) && !lines.includes(l.tag) && l.needs}<small class="muted">включится отметкой в профиле здоровья</small>{/if}
								</label>
							{/each}
						</fieldset>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
{/if}

<style>
	.mini,
	.stop {
		font-variant-emoji: text;
	}
	.mini {
		font-size: 12px;
		line-height: 1;
		vertical-align: middle;
	}
	.rl {
		display: grid;
		gap: 6px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}
	/* neutral on purpose (Spec 013): a reminder, not an alarm */
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 28px;
		padding: 2px 10px;
		border: 1px solid var(--line);
		border-radius: 14px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 12px;
		font-weight: 600;
	}
	.chip[aria-expanded='true'] {
		border-color: var(--muted);
	}
	.lim {
		color: var(--muted);
		font-weight: 500;
	}
	.icon {
		display: inline-grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: 16px;
		background: none;
		color: var(--muted);
	}
	.icon.on {
		color: var(--text);
		background: var(--surface);
	}
	.why {
		margin: 0;
		font-size: 13px;
		line-height: 1.4;
	}
	.muted {
		color: var(--muted);
		font-size: 12px;
	}
	.err {
		margin: 0;
		font-size: 13px;
		color: var(--muted);
	}
	.edit {
		display: grid;
		gap: 8px;
	}
	.edit p {
		margin: 0;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
	}
	legend {
		padding: 0 0 4px;
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
	}
	label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 32px;
		font-size: 13px;
	}
	label small {
		flex-basis: 100%;
	}
</style>
