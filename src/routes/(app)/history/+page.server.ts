import type { PageServerLoad } from './$types';
import { history, series } from '$lib/server/report';
import { getSetting } from '$lib/server/settings';

export const load: PageServerLoad = async ({ url }) => {
	const limit = Math.min(200, Number(url.searchParams.get('n')) || 60);
	return {
		runs: history(limit),
		spark: series(60),
		timezone: getSetting('timezone')
	};
};
