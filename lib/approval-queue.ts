import type { Impact } from "./event-fit";
import { formatTime } from "./date-utils";
import type { Timeslot } from "./timeslots";

export type QueueRow = {
	signupId: string;
	signedUpAt: number;
	studentName: string;
	timeslots: Timeslot[];
	event: {
		id: string;
		title: string;
		date: string;
		startTime: string;
		endTime: string;
	};
	spotsTotal: number;
	scheduledCount: number;
	wouldFill: boolean;
	isFull: boolean;
	scheduleKnown: boolean;
	impacts: Impact[];
};

export type QueueAction = "approve" | "reject";

export type ApprovalQueueState = {
	acted: ReadonlyArray<{ signupId: string; action: QueueAction }>;
};

export const initialApprovalQueue: ApprovalQueueState = { acted: [] };

export function act(
	state: ApprovalQueueState,
	signupId: string,
	action: QueueAction,
): ApprovalQueueState {
	return {
		acted: [...state.acted.filter((entry) => entry.signupId !== signupId), { signupId, action }],
	};
}

export function restore(state: ApprovalQueueState, signupId: string): ApprovalQueueState {
	return { acted: state.acted.filter((entry) => entry.signupId !== signupId) };
}

const labels = { class: "Class", work: "Confirmed work", preference: "Preferred time off" };

function timeRange(slot: Timeslot) {
	return `${formatTime(slot.startTime)}–${formatTime(slot.endTime)}`;
}

function visibleRows(rows: QueueRow[], state: ApprovalQueueState) {
	const acted = new Set(state.acted.map((entry) => entry.signupId));

	return rows.filter((row) => !acted.has(row.signupId));
}

function approvalsInFlight(rows: QueueRow[], state: ApprovalQueueState, eventId: string) {
	const onEvent = new Set(
		rows.flatMap((row) => (row.event.id === eventId ? [row.signupId] : [])),
	);

	return state.acted.filter(
		(entry) => entry.action === "approve" && onEvent.has(entry.signupId),
	).length;
}

function consequenceOf(scheduled: number, spotsTotal: number) {
	if (scheduled >= spotsTotal) return `${scheduled}/${spotsTotal} · full`;

	if (scheduled + 1 === spotsTotal) return "Fills the last spot";

	return `${scheduled + 1} of ${spotsTotal} spots filled after approval`;
}

export function conflictNote(row: Pick<QueueRow, "impacts">) {
	return row.impacts.map((item) => `${labels[item.source]} · ${timeRange(item)}`).join(" · ") || null;
}

function rowView(row: QueueRow, scheduled: number) {
	const isFull = scheduled >= row.spotsTotal;
	const consequence = consequenceOf(scheduled, row.spotsTotal);

	return {
		signupId: row.signupId,
		studentName: row.studentName,
		slots: row.timeslots.map(timeRange).join(", "),
		consequence,
		conflict: conflictNote(row),
		scheduleKnown: row.scheduleKnown,
		approve: isFull
			? { enabled: false, label: "Event full" }
			: { enabled: true, label: "Approve" },
	};
}

export type QueueRowView = ReturnType<typeof rowView>;

export function fittingSignups<T extends Pick<QueueRow, "signupId" | "scheduleKnown" | "impacts">>(
	pending: T[],
	openSpots: number,
): Array<T["signupId"]> {
	return pending
		.filter((row) => row.scheduleKnown && !row.impacts.length)
		.slice(0, Math.max(0, openSpots))
		.map((signup) => signup.signupId);
}

export function approveFitting(signupIds: string[]) {
	if (signupIds.length === 0) return null;

	const noun = signupIds.length === 1 ? "student" : "students";

	return { label: `Approve ${signupIds.length} available ${noun}`, signupIds };
}

type QueueGroup = {
	event: QueueRow["event"];
	rows: QueueRowView[];
	approveFitting: ReturnType<typeof approveFitting>;
};

export function queueGroups(rows: QueueRow[], state: ApprovalQueueState): QueueGroup[] {
	const byEvent = new Map<string, QueueRow[]>();

	for (const row of visibleRows(rows, state).toSorted((a, b) => a.signedUpAt - b.signedUpAt)) {
		byEvent.set(row.event.id, [...(byEvent.get(row.event.id) ?? []), row]);
	}

	return [...byEvent.values()].map((eventRows) => {
		const [first] = eventRows;
		const scheduled = first.scheduledCount + approvalsInFlight(rows, state, first.event.id);

		return {
			event: first.event,
			rows: eventRows.map((row) => rowView(row, scheduled)),
			approveFitting: approveFitting(
				fittingSignups(eventRows, first.spotsTotal - scheduled),
			),
		};
	});
}

const SKIP_REASONS = [
	{ reason: "review", words: "for individual review" },
	{ reason: "full", words: "because the event is full" },
	{ reason: "past", words: "because the event is over" },
	{ reason: "missing", words: "no longer pending" },
] as const;

type SkipReason = (typeof SKIP_REASONS)[number]["reason"];

export function bulkApprovalSummary({
	approved,
	skipped,
}: {
	approved: string[];
	skipped: Array<{ signupId: string; reason: SkipReason }>;
}) {
	const noun = approved.length === 1 ? "signup" : "signups";

	const reasons = SKIP_REASONS.flatMap(({ reason, words }) => {
		const count = skipped.filter((skip) => skip.reason === reason).length;

		return count === 0 ? [] : [`${count} ${words}`];
	});

	return {
		title: `Approved ${approved.length} ${noun}`,
		description: reasons.length === 0 ? null : `Skipped ${reasons.join(" and ")}`,
	};
}

export function pendingCount(rows: QueueRow[], state: ApprovalQueueState) {
	return visibleRows(rows, state).length;
}
