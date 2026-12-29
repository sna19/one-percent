import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { isCrossSiteForm } from '#lib/server/csrf.js';
import { manifestHref, startName } from '#lib/startScreen.js';

export const handle: Handle = ({ event, resolve }) => {
	if (isCrossSiteForm(event.request, event.url)) {
		return new Response('Cross-site form submissions are forbidden', { status: 403 });
	}
	// a page links the manifest of its own screen: «На экран Домой» saves this screen, not the first one
	const at = event.url.pathname + event.url.search;
	const href = manifestHref(at).replaceAll('&', '&amp;');
	return resolve(event, {
		transformPageChunk: ({ html }) =>
			html
				.replace('href="/manifest.webmanifest"', `href="${href}"`)
				.replace('name="apple-mobile-web-app-title" content="1%"', `name="apple-mobile-web-app-title" content="${startName(at)}"`)
	});
};

/** The data file is the usual failure on the NAS (volume permissions): say so on screen. */
export const handleError: HandleServerError = ({ kind, error }) => {
	// a page not found (and the like) keeps its own status and text
	if (kind !== 'unknown') return;
	console.error(error);
	if (error instanceof Error && error.name === 'SqliteError') {
		return { message: `файл данных недоступен (${error.message})` };
	}
	return { message: 'Internal Error' };
};
