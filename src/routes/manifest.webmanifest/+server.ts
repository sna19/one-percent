import { startName, startOf } from '#lib/startScreen.js';

/** The web app manifest of the screen asked for: an icon on the Home Screen opens that screen (owner 28.12.2026). */
export function GET({ url }) {
	const raw = url.searchParams.get('start');
	const name = startName(raw);
	const body = {
		name,
		short_name: name,
		lang: 'ru',
		start_url: startOf(raw),
		scope: '/',
		display: 'standalone',
		background_color: '#f6f5f2',
		theme_color: '#f6f5f2',
		icons: [
			{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
			{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
			{ src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
		]
	};
	return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' } });
}
