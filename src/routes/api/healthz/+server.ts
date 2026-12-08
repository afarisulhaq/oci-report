import { latest } from '$lib/server/report';
import { preflight } from '$lib/server/preflight';

export const GET = async () => {
	const { run } = latest();
	const problems = preflight().map((p) => p.code);
	return new Response(
		JSON.stringify({
			ok: problems.length === 0,
			last_run: run?.started_at ?? null,
			last_ok: run ? Boolean(run.ok) : null,
			problems
		}),
		{ headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }
	);
};
