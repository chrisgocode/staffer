import { formatTime } from "./date-utils";

type Placement = {
	userId: string;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
};

export type DraftShift = Placement & { userName: string };

export type DraftSummary = {
	added: DraftShift[];
	changed: Array<{ before: DraftShift; after: DraftShift }>;
	removed: DraftShift[];
	total: number;
};

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function placementKey(shift: Placement) {
	return `${shift.userId}-${shift.dayOfWeek}-${shift.startTime}-${shift.endTime}`;
}

function byPlacement(a: DraftShift, b: DraftShift) {
	return (
		a.dayOfWeek - b.dayOfWeek ||
		a.startTime.localeCompare(b.startTime) ||
		a.endTime.localeCompare(b.endTime)
	);
}

function withoutMatches<T extends Placement>(shifts: T[], against: Placement[]) {
	const available = new Map<string, number>();

	for (const shift of against) {
		available.set(placementKey(shift), (available.get(placementKey(shift)) ?? 0) + 1);
	}

	return shifts.filter((shift) => {
		const remaining = available.get(placementKey(shift)) ?? 0;

		if (remaining === 0) return true;

		available.set(placementKey(shift), remaining - 1);

		return false;
	});
}

export function introducedShifts<T extends Placement>(
	snapshot: T[],
	{ draft, published }: { draft: Placement[]; published: Placement[] },
) {
	const unpublished = new Set(withoutMatches(snapshot, published));

	return withoutMatches(snapshot, draft).filter((shift) => unpublished.has(shift));
}

function leftoversOf(shifts: DraftShift[], userId: string) {
	return shifts.filter((shift) => shift.userId === userId).toSorted(byPlacement);
}

export function summarizeDraft(draft: DraftShift[], published: DraftShift[]): DraftSummary {
	const draftOnly = withoutMatches(draft, published);
	const publishedOnly = withoutMatches(published, draft);

	const added: DraftShift[] = [];
	const removed: DraftShift[] = [];
	const changed: DraftSummary["changed"] = [];

	for (const userId of new Set([...draftOnly, ...publishedOnly].map((s) => s.userId))) {
		const after = leftoversOf(draftOnly, userId);
		const before = leftoversOf(publishedOnly, userId);
		const pairs = Math.min(before.length, after.length);

		changed.push(
			...before.slice(0, pairs).map((shift, index) => ({ before: shift, after: after[index] })),
		);
		added.push(...after.slice(pairs));
		removed.push(...before.slice(pairs));
	}

	return { added, changed, removed, total: added.length + changed.length + removed.length };
}

export function draftBarView({
	summary,
	hasDraft,
	isSaving,
}: {
	summary: DraftSummary;
	hasDraft: boolean;
	isSaving: boolean;
}) {
	const noun = summary.total === 1 ? "change" : "changes";

	return {
		headline:
			summary.total === 0 ? "No unpublished changes" : `${summary.total} unpublished ${noun}`,
		canReview: summary.total > 0,
		canPublish: summary.total > 0 && !isSaving,
		canDiscard: hasDraft && !isSaving,
	};
}

const MINUTE = 60_000;

export function editedByLabel({ name, updatedAt }: { name: string; updatedAt: number }, now: number) {
	const minutes = Math.floor(Math.max(0, now - updatedAt) / MINUTE);
	const hours = Math.floor(minutes / 60);
	const days = Math.floor(hours / 24);

	let ago = `${days} ${days === 1 ? "day" : "days"} ago`;

	if (minutes < 1) ago = "just now";
	else if (hours < 1) ago = `${minutes} min ago`;
	else if (days < 1) ago = `${hours} hr ago`;

	return `Edited by ${name} · ${ago}`;
}

export function reviewLine(shift: DraftShift) {
	return `${shift.userName} · ${WEEKDAYS[shift.dayOfWeek]} ${formatTime(shift.startTime)} - ${formatTime(shift.endTime)}`;
}

export function withShownIds<T extends DraftShift & { _id: string }>(
	saved: T[],
	shown: T[],
): T[] {
	const shownIds = new Map<string, Array<T["_id"]>>();

	for (const shift of shown) {
		shownIds.set(placementKey(shift), [...(shownIds.get(placementKey(shift)) ?? []), shift._id]);
	}

	return saved.map((shift) => {
		const shownId = shownIds.get(placementKey(shift))?.shift();

		return shownId === undefined ? shift : { ...shift, _id: shownId };
	});
}
