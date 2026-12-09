<script lang="ts">
	import { isoRuns } from '#lib/food.js';
	import { PLACES } from './mentor.js';

	/** «Вне дома»: where you are → what to pick, what to watch, one trick. Tap a place to open it. */
</script>

<p class="lead">Где вы — что выбрать, чтобы не было лишней соли, жира и сахара.</p>
<ul class="places">
	{#each PLACES as p (p.name)}
		<li>
			<details>
				<summary>{p.name}</summary>
				<p><b class="good">Лучше:</b> {isoRuns(p.better)}</p>
				<p><b class="bad">Осторожно:</b> {isoRuns(p.careful)}</p>
				<p class="tip">{isoRuns(p.tip)}</p>
			</details>
		</li>
	{/each}
</ul>

<style>
	.lead {
		margin: 4px 0 6px;
		font-size: 13px;
		color: var(--muted);
	}
	.places {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		border-bottom: 1px solid var(--line);
	}
	summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		font-size: 15px;
		font-weight: 600;
		cursor: pointer;
	}
	p {
		margin: 0 0 6px;
		font-size: 14px;
		line-height: 1.4;
	}
	.good {
		color: color-mix(in srgb, var(--ink-green) 80%, var(--text));
	}
	.bad {
		color: #d6453d;
	}
	.tip {
		color: var(--muted);
		margin-bottom: 10px;
	}
</style>
