export type Status = 'ok' | 'warn' | 'high' | 'over' | 'info' | 'error';

export interface ReportRow {
	cells: string[];
	status: Status;
	values?: Record<string, unknown>;
}

export interface ReportSection {
	id: string;
	title: string;
	columns: string[];
	rows: ReportRow[];
	note?: string;
}

export interface ReportData {
	generated_at: string;
	timezone: string;
	region: string;
	currency: string;
	account: 'payg' | 'free' | 'unknown' | '';
	lang: string;
	sections: ReportSection[];
	alerts: string[];
	errors: string[];
	setup_needed: boolean;
}

export interface RunSummary {
	id: number;
	started_at: string;
	finished_at: string | null;
	ok: boolean;
	exit_code: number | null;
	duration_ms: number | null;
	channels: string;
	error: string | null;
}

export const STATUS_ORDER: Status[] = ['over', 'high', 'warn', 'ok', 'info'];
