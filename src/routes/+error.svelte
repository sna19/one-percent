<script lang="ts">
	import { page } from '$app/state';

	/**
	 * 29.12.2026: the error page says what broke (the message from hooks) and gives the one usual cure — a fresh load
	 * of the app, which also picks up a newer version after a deploy. The error itself is in the NAS log.
	 */
	function reload() {
		location.reload();
	}
</script>

<svelte:head><title>Ошибка · 1%</title></svelte:head>

<main>
	{#if page.status === 404}
		<h1>Такой страницы нет</h1>
	{:else}
		<h1>Не открылось</h1>
		<p class="code">{page.status}{page.error?.message ? ` · ${page.error.message}` : ''}</p>
		<p>Ошибка записана в журнал приложения. Обычно помогает загрузить приложение заново.</p>
		<button onclick={reload}>Обновить</button>
	{/if}
	<a href="/">На главный экран</a>
</main>

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: calc(env(safe-area-inset-top) + 48px) 20px 40px;
		display: grid;
		gap: 12px;
		justify-items: start;
	}
	h1 {
		margin: 0;
		font-size: 28px;
	}
	p {
		margin: 0;
		color: var(--muted);
		font-size: 15px;
	}
	.code {
		color: var(--text);
		font-size: 14px;
		overflow-wrap: anywhere;
	}
	button {
		min-height: 44px;
		padding: 0 20px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	a {
		color: var(--link);
	}
</style>
