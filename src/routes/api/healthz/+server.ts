import { latest } from '$lib/server/report';

export const GET = async () => {
	const { run } = latest();
	return new Response(
		JSON.stringify({
			ok: true,
			last_run: run?.started_at ?? null,
			last_ok: run ? Boolean(run.ok) : null
		}),
		{ headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }
	);
};
