type Request = { date: string; startTime: string; status: "OPEN" | "COVERED"; offers: number; coveredBy: string | null; stale: boolean };

type Work = { date: string; startTime: string; endTime: string; shiftId?: string };

export function requestStatus(request: Request) {
	if (request.stale) return "Your shift changed. Withdraw this and ask again.";

	if (request.status === "COVERED") return `Covered by ${request.coveredBy ?? "a coworker"}`;

	if (request.offers === 0) return "Waiting for a volunteer";

	return `${request.offers} ${request.offers === 1 ? "offer" : "offers"}, waiting for an admin`;
}

export function askableShifts<T extends Work>(work: T[], mine: Request[]) {
	return work.filter((item) => item.shiftId !== undefined && !mine.some((request) => request.date === item.date && request.startTime === item.startTime));
}

export function requestTone(request: Pick<Request, "status" | "stale">) {
	if (request.stale) return "changed";

	return request.status === "COVERED" ? "covered" : "open";
}

type Keyed = { shiftId: string; date: string };

export function coverageMarks(coverage: { mine: (Request & Keyed)[]; open: Keyed[] } | undefined) {
	const mine = coverage?.mine.filter((request) => request.status === "OPEN" && !request.stale) ?? [];

	return new Set([...mine, ...(coverage?.open ?? [])].map((request) => `${request.shiftId}|${request.date}`));
}
