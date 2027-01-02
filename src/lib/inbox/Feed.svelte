<script lang="ts">
	import RecordCard from './RecordCard.svelte';
	import { pinnedFirst, type InboxFolderView, type InboxItemView, type InboxSort } from '../inbox.js';

	/**
	 * 2.1.2027 (owner): «Во входящих, в памяти, я хочу увидеть все записи включая внутренние, как лента, которую
	 * читаешь. Красивое разделение, бегущее пальцем. Если текст большой, то свёрнут, а внизу „продолжить“ — и сразу же
	 * раскрывается. Если я в категории, то лента только из этой категории». Every record — in folders or not — whole
	 * and formatted, one card after another, split by day. The same day: the one view of records («вид есть только один
	 * и единый»), the pinned on top under «Закреплённые»; each record is the shared card.
	 */
	interface Props {
		/** what the feed shows, filtered and in order */
		items: InboxItemView[];
		folders: InboxFolderView[];
		now: Date;
		sort: InboxSort;
		/** the folder's name on each card: the feed is of several folders */
		chip: boolean;
		/** false — one run, each card with its date (a folder of words reads as the list it was) */
		days?: boolean;
		onOpen: (i: InboxItemView) => void;
		onPin: (i: InboxItemView, on: boolean) => void;
		onDelete: (i: InboxItemView) => void;
		onToss: (i: InboxItemView) => void;
	}
	let { items, folders, now, sort, chip, days = true, onOpen, onPin, onDelete, onToss }: Props = $props();

	const folderOf = (i: InboxItemView) => folders.find((f) => f.id === i.folderId) ?? null;

	const fmtTime = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
	const fmtDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
	const fmtDayYear = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
	const fmtShort = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
	const stamp = (i: InboxItemView) => (sort === 'updated' ? i.updatedAt : i.createdAt);
	const dayKey = (iso: string) => {
		const d = new Date(iso);
		return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
	};
	function dayTitle(iso: string): string {
		const d = new Date(iso);
		const today = new Date(now);
		today.setHours(0, 0, 0, 0);
		const that = new Date(d);
		that.setHours(0, 0, 0, 0);
		const days = Math.round((today.getTime() - that.getTime()) / 86_400_000);
		if (days <= 0) return 'Сегодня';
		if (days === 1) return 'Вчера';
		return d.getFullYear() === now.getFullYear() ? fmtDay.format(d) : fmtDayYear.format(d);
	}
	/** the pinned first; then by day for the date orders, one run for «по имени» */
	const groups = $derived.by(() => {
		const pinned = pinnedFirst(items.filter((i) => i.pinnedAt));
		const rest = items.filter((i) => !i.pinnedAt);
		const out: { key: string; title: string; items: InboxItemView[]; pinned?: boolean }[] = [];
		if (pinned.length) out.push({ key: 'pinned', title: 'Закреплённые', items: pinned, pinned: true });
		if (sort === 'name' || !days) {
			if (rest.length) out.push({ key: 'all', title: pinned.length ? 'Остальные' : '', items: rest });
			return out;
		}
		for (const i of rest) {
			const k = dayKey(stamp(i));
			const last = out.at(-1);
			if (last?.key === k) last.items.push(i);
			else out.push({ key: k, title: dayTitle(stamp(i)), items: [i] });
		}
		return out;
	});
	/** a pinned card says its day, the others their time under the day's heading */
	const timeOf = (i: InboxItemView, pinned: boolean) => (pinned || sort === 'name' || !days ? fmtShort.format(new Date(stamp(i))) : fmtTime.format(new Date(stamp(i))));
</script>

{#if items.length}
	<div class="feed">
		{#each groups as g (g.key)}
			{#if g.title}<h3 class="day">{g.title}</h3>{/if}
			{#each g.items as i (i.clientId)}
				<RecordCard item={i} folder={folderOf(i)} {chip} time={timeOf(i, !!g.pinned)} {now} {onOpen} {onPin} {onDelete} {onToss} />
			{/each}
		{/each}
	</div>
{:else}
	<p class="empty">Здесь пока нет записей.</p>
{/if}

<style>
	.feed {
		display: grid;
		gap: 10px;
		margin-bottom: 12px;
	}
	.day {
		position: sticky;
		top: 0;
		z-index: 2;
		margin: 8px 0 -2px;
		padding: 6px 4px;
		background: var(--bg);
		color: var(--muted);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.02em;
	}
	.empty {
		margin: 24px 8px;
		color: var(--muted);
		text-align: center;
	}
</style>
