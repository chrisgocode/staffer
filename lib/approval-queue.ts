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
	classConflict: Timeslot | null;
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

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

	return `${scheduled}/${spotsTotal} → ${scheduled + 1}/${spotsTotal}`;
}

function rowView(row: QueueRow, scheduled: number) {
	const isFull = scheduled >= row.spotsTotal;
	const consequence = consequenceOf(scheduled, row.spotsTotal);

	const weekday = WEEKDAYS[new Date(`${row.event.date}T00:00:00Z`).getUTCDay()];

	return {
		signupId: row.signupId,
		studentName: row.studentName,
		slots: row.timeslots.map(timeRange).join(", "),
		consequence,
		conflict: row.classConflict && `Class ${timeRange(row.classConflict)} ${weekday}`,
		approve: isFull
			? { enabled: false, label: "Event full" }
			: { enabled: true, label: "Approve" },
	};
}

export type QueueRowView = ReturnType<typeof rowView>;

export function queueGroups(rows: QueueRow[], state: ApprovalQueueState) {
	const groups = new Map<string, { event: QueueRow["event"]; rows: QueueRowView[] }>();

	for (const row of visibleRows(rows, state).toSorted((a, b) => a.signedUpAt - b.signedUpAt)) {
		const scheduled = row.scheduledCount + approvalsInFlight(rows, state, row.event.id);
		const group = groups.get(row.event.id) ?? { event: row.event, rows: [] };
		group.rows.push(rowView(row, scheduled));
		groups.set(row.event.id, group);
	}

	return [...groups.values()];
}

export function pendingCount(rows: QueueRow[], state: ApprovalQueueState) {
	return visibleRows(rows, state).length;
}
