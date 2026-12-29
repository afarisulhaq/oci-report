/** Browser side of passkey login and registration. */

/** POSTs JSON and returns JSON. A failure becomes an Error with a readable message, whatever the body is. */
export async function postJson<T>(url: string, body?: unknown): Promise<T> {
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body ?? {})
	});
	const data = await res.json().catch(() => null);
	if (!res.ok || !data) throw new Error(data?.message ?? `Server tidak bisa memproses passkey (HTTP ${res.status}).`);
	return data as T;
}

export function passkeyMessage(e: unknown): string {
	const { name, message } = e as Error;
	if (name === 'NotAllowedError') return 'Passkey dibatalkan atau waktunya habis. Coba lagi.';
	if (name === 'InvalidStateError') return 'Perangkat ini sudah punya passkey untuk dashboard ini.';
	return message;
}

/** "Android SM-S918B, Chrome". navigator.platform is useless here: Android phones report "Linux armv81". */
export function describeDevice(ua: string, model = ''): string {
	const os = /Android/.test(ua)
		? 'Android'
		: /iPhone/.test(ua)
			? 'iPhone'
			: /iPad/.test(ua)
				? 'iPad'
				: /Windows/.test(ua)
					? 'Windows'
					: /Mac OS X|Macintosh/.test(ua)
						? 'Mac'
						: /CrOS/.test(ua)
							? 'ChromeOS'
							: /Linux/.test(ua)
								? 'Linux'
								: 'Perangkat';
	const browser = /EdgA?\//.test(ua)
		? 'Edge'
		: /SamsungBrowser\//.test(ua)
			? 'Samsung Internet'
			: /OPR\//.test(ua)
				? 'Opera'
				: /Firefox\/|FxiOS\//.test(ua)
					? 'Firefox'
					: /Chrome\/|CriOS\//.test(ua)
						? 'Chrome'
						: /Safari\//.test(ua)
							? 'Safari'
							: '';
	// Chrome freezes the model in the user agent to "K"; the real one comes from client hints.
	const named = os === 'Android' ? model || (/Android [^;)]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(ua)?.[1] ?? '') : '';
	const phone = named.length > 1 && !/^(Mobile|Tablet|rv:)/.test(named) ? ` ${named}` : '';
	return `${os}${phone}${browser ? `, ${browser}` : ''}`.slice(0, 40);
}

export async function deviceName(): Promise<string> {
	const hints = (navigator as Navigator & { userAgentData?: { getHighEntropyValues(k: string[]): Promise<{ model?: string }> } }).userAgentData;
	const model = await hints?.getHighEntropyValues(['model']).then((h) => h.model, () => '');
	return describeDevice(navigator.userAgent, model ?? '');
}
