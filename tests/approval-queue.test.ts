import { describe, expect, test } from "bun:test";
import {
	type QueueRow,
	act,
	bulkApprovalSummary,
	fittingSignups,
	initialApprovalQueue,
	pendingCount,
	queueGroups,
	restore,
} from "../lib/approval-queue";

const OPEN_HOUSE = {
	id: "open-house",
	title: "Open House",
	date: "2026-03-10",
	startTime: "10:00",
	endTime: "14:00",
};

const CAREER_FAIR = {
	id: "career-fair",
	title: "Career Fair",
	date: "2026-03-20",
	startTime: "09:00",
	endTime: "12:00",
};

function row(overrides: Partial<QueueRow> & Pick<QueueRow, "signupId">): QueueRow {
	return {
		signedUpAt: 0,
		studentName: "Sam Student",
		timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		event: OPEN_HOUSE,
		spotsTotal: 6,
		scheduledCount: 2,
		wouldFill: false,
		isFull: false,
		scheduleKnown: true, impacts: [],
		...overrides,
	};
}

function rowViews(rows: QueueRow[], state = initialApprovalQueue) {
	return queueGroups(rows, state).flatMap((group) => group.rows);
}

describe("the approval queue", () => {
	test("groups signups by event, each event placed by its oldest signup", () => {
		const rows = [
			row({ signupId: "a", signedUpAt: 1, studentName: "Ann", event: CAREER_FAIR }),
			row({ signupId: "b", signedUpAt: 2, studentName: "Ben" }),
			row({ signupId: "c", signedUpAt: 3, studentName: "Cal", event: CAREER_FAIR }),
		];

		expect(
			queueGroups(rows, initialApprovalQueue).map((group) => [
				group.event.title,
				group.rows.map((view) => view.studentName),
			]),
		).toEqual([
			["Career Fair", ["Ann", "Cal"]],
			["Open House", ["Ben"]],
		]);
	});

	test("a row says what approving does to the event's headcount", () => {
		expect(rowViews([row({ signupId: "a" })])[0].consequence).toBe("3 of 6 spots filled after approval");

		expect(
			rowViews([row({ signupId: "a", scheduledCount: 5, wouldFill: true })])[0]
				.consequence,
		).toBe("Fills the last spot");
	});

	test("Approve is disabled with Event full when no spots remain", () => {
		const [view] = rowViews([
			row({ signupId: "a", scheduledCount: 6, isFull: true }),
		]);

		expect(view.approve).toEqual({ enabled: false, label: "Event full" });
		expect(view.consequence).toBe("6/6 · full");
	});

	test("an open event's row can be approved", () => {
		expect(rowViews([row({ signupId: "a" })])[0].approve).toEqual({
			enabled: true,
			label: "Approve",
		});
	});

	test("approving or rejecting takes the row out of the queue at once", () => {
		const rows = [
			row({ signupId: "a", studentName: "Ann" }),
			row({ signupId: "b", studentName: "Ben" }),
			row({ signupId: "c", studentName: "Cal" }),
		];

		const state = act(act(initialApprovalQueue, "a", "approve"), "c", "reject");

		expect(rowViews(rows, state).map((view) => view.studentName)).toEqual(["Ben"]);
		expect(pendingCount(rows, state)).toBe(1);
	});

	test("an approval still on its way to the server counts toward the event's headcount", () => {
		const rows = [
			row({ signupId: "a", studentName: "Ann", scheduledCount: 4 }),
			row({ signupId: "b", studentName: "Ben", scheduledCount: 4 }),
			row({ signupId: "c", studentName: "Cal", scheduledCount: 4, event: CAREER_FAIR }),
		];

		const state = act(initialApprovalQueue, "a", "approve");

		expect(
			rowViews(rows, state).map((view) => [view.studentName, view.consequence]),
		).toEqual([
			["Ben", "Fills the last spot"],
			["Cal", "5 of 6 spots filled after approval"],
		]);
	});

	test("an approval the server has recorded is not counted twice", () => {
		const before = [
			row({ signupId: "a", studentName: "Ann", scheduledCount: 4 }),
			row({ signupId: "b", studentName: "Ben", scheduledCount: 4 }),
		];

		const state = act(initialApprovalQueue, "a", "approve");
		const after = [row({ signupId: "b", studentName: "Ben", scheduledCount: 5, wouldFill: true })];

		expect(rowViews(before, state)[0].consequence).toBe("Fills the last spot");
		expect(rowViews(after, state)[0].consequence).toBe("Fills the last spot");
	});

	test("the last open spot taken by an approval in flight makes the next row Event full", () => {
		const rows = [
			row({ signupId: "a", studentName: "Ann", scheduledCount: 5, wouldFill: true }),
			row({ signupId: "b", studentName: "Ben", scheduledCount: 5, wouldFill: true }),
		];

		const [ben] = rowViews(rows, act(initialApprovalQueue, "a", "approve"));

		expect(ben.approve).toEqual({ enabled: false, label: "Event full" });
	});

	test("Undo or a failed save puts the row back where it was", () => {
		const rows = [
			row({ signupId: "a", studentName: "Ann" }),
			row({ signupId: "b", studentName: "Ben" }),
		];

		const rejected = act(initialApprovalQueue, "a", "reject");

		expect(rowViews(rows, restore(rejected, "a")).map((view) => view.studentName)).toEqual([
			"Ann",
			"Ben",
		]);
	});

	test("a row warns when a slot overlaps the student's class that day", () => {
		const [view] = rowViews([
			row({ signupId: "a", impacts: [{ source: "class", startTime: "10:30", endTime: "11:00" }] }),
		]);

		expect(view.conflict).toBe("Class · 10:30 AM–11:00 AM");
	});

	test("a row lists the student's slots", () => {
		const [view] = rowViews([
			row({
				signupId: "a",
				timeslots: [
					{ startTime: "10:00", endTime: "11:00" },
					{ startTime: "13:00", endTime: "14:00" },
				],
			}),
		]);

		expect(view.slots).toBe("10:00 AM–11:00 AM, 1:00 PM–2:00 PM");
		expect(view.conflict).toBeNull();
	});

	test("with every row handled the queue is empty", () => {
		const rows = [row({ signupId: "a" })];

		expect(queueGroups(rows, act(initialApprovalQueue, "a", "reject"))).toEqual([]);
		expect(queueGroups([], initialApprovalQueue)).toEqual([]);
	});
});

describe("Approve N that fit", () => {
	test("offers the oldest signups that fit in the event's open spots", () => {
		const rows = [
			row({ signupId: "a", signedUpAt: 1, studentName: "Ann", scheduledCount: 4 }),
			row({ signupId: "b", signedUpAt: 2, studentName: "Ben", scheduledCount: 4 }),
			row({ signupId: "c", signedUpAt: 3, studentName: "Cal", scheduledCount: 4 }),
		];

		expect(queueGroups(rows, initialApprovalQueue)[0].approveFitting).toEqual({
			label: "Approve 2 available students",
			signupIds: ["a", "b"],
		});
	});

	test("a single fitting signup reads in the singular", () => {
		const rows = [
			row({ signupId: "a", scheduledCount: 5, wouldFill: true }),
			row({ signupId: "b", scheduledCount: 5, wouldFill: true }),
		];

		expect(queueGroups(rows, initialApprovalQueue)[0].approveFitting?.label).toBe(
			"Approve 1 available student",
		);
	});

	test("is hidden when nothing fits", () => {
		const rows = [row({ signupId: "a", scheduledCount: 6, isFull: true })];

		expect(queueGroups(rows, initialApprovalQueue)[0].approveFitting).toBeNull();
	});

	test("counts approvals still in flight against the open spots", () => {
		const rows = [
			row({ signupId: "a", scheduledCount: 4 }),
			row({ signupId: "b", scheduledCount: 4 }),
			row({ signupId: "c", scheduledCount: 4 }),
		];

		expect(
			queueGroups(rows, act(initialApprovalQueue, "a", "approve"))[0].approveFitting,
		).toEqual({ label: "Approve 1 available student", signupIds: ["b"] });
	});

	test("on an event page the pending signups that fit are the oldest ones up to the open spots", () => {
		const pending = ["a", "b", "c"].map((signupId) => row({ signupId }));

		expect(fittingSignups(pending, 2)).toEqual(["a", "b"]);
		expect(fittingSignups(pending, 0)).toEqual([]);
		expect(fittingSignups(pending, 5)).toEqual(["a", "b", "c"]);
	});

	test("the result says how many were approved and why any were skipped", () => {
		expect(bulkApprovalSummary({ approved: ["a", "b"], skipped: [] })).toEqual({
			title: "Approved 2 signups",
			description: null,
		});

		expect(
			bulkApprovalSummary({
				approved: ["a"],
				skipped: [
					{ signupId: "b", reason: "full" },
					{ signupId: "c", reason: "full" },
					{ signupId: "d", reason: "missing" },
				],
			}),
		).toEqual({
			title: "Approved 1 signup",
			description: "Skipped 2 because the event is full and 1 no longer pending",
		});

		expect(
			bulkApprovalSummary({ approved: [], skipped: [{ signupId: "a", reason: "past" }] }),
		).toEqual({
			title: "Approved 0 signups",
			description: "Skipped 1 because the event is over",
		});
	});
});

test("bulk approval fills spots only from students with known, conflict-free schedules", () => {
	const rows = [
		row({ signupId: "unknown", scheduleKnown: false }),
		row({ signupId: "busy", impacts: [{ source: "class", startTime: "10:00", endTime: "11:00" }] }),
		row({ signupId: "free" }),
	];

	expect(fittingSignups(rows, 1)).toEqual(["free"]);
});
