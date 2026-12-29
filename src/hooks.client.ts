import type { HandleClientError } from '@sveltejs/kit/hooks';

/**
 * 29.12.2026 (owner: «давление не работает… 500»): an error in the browser never reached the NAS log, so it could not
 * be seen. It is sent to /api/client-error (written to the container log, read by `deploy logs`) and its own text is
 * shown on the error page instead of a bare «Internal Error».
 */
function send(report: Record<string, unknown>) {
	void fetch('/api/client-error', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ build: __BUILD_TIME__, agent: navigator.userAgent, ...report }),
		keepalive: true
	}).catch(() => {});
}
const stackOf = (e: unknown) => (e instanceof Error ? (e.stack ?? '') : '').split('\n').slice(0, 8).join('\n');

// an error after the page is on screen (a tap, a timer) does not reach handleError: it is reported too, once each
const seen = new Set<string>();
function late(e: unknown) {
	const message = e instanceof Error ? e.message : String(e);
	if (seen.has(message) || seen.size > 20) return;
	seen.add(message);
	send({ status: 'js', message, stack: stackOf(e), url: location.pathname + location.search, route: '' });
}
window.addEventListener('error', (ev) => late(ev.error ?? ev.message));
window.addEventListener('unhandledrejection', (ev) => late(ev.reason));

export const handleError: HandleClientError = ({ kind, error, event }) => {
	// a page not found or an app error already says what it is; only what was thrown unexpectedly is reported
	if (kind !== 'unknown') return;
	const e = error instanceof Error ? error : new Error(String(error));
	send({ status: 500, message: e.message, stack: stackOf(e), url: event.url.pathname + event.url.search, route: event.route.id });
	return { message: e.message || 'Internal Error' };
};
