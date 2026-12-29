/**
 * 29.12.2026: an error that happened in the browser (src/hooks.client.ts), written to the container log so that
 * `deploy logs` shows it. Only text, cut short; nothing is stored.
 */
const cut = (v: unknown, n: number) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (b && typeof b === 'object') {
		console.error(
			`[client-error] ${cut(b.status, 4)} ${cut(b.url, 200)} route=${cut(b.route, 100)} build=${cut(b.build, 40)}\n` +
				`  ${cut(b.message, 500)}\n  ${cut(b.stack, 1500).replaceAll('\n', '\n  ')}\n  ${cut(b.agent, 200)}`
		);
	}
	return new Response(null, { status: 204 });
}
