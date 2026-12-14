import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setNewYorkTime } from "./support/clock";
import {
	type Backend,
	createEvent,
	createSemester,
	createSignup,
	newBackend,
	publishStaffSchedule,
	rejectionOf,
	signIn,
	studentWithClasses,
} from "./support/convex";

const MARCH_1_IN_NEW_YORK = "2026-03-01 12:00 New York";

const TUESDAY_MARCH_10 = "2026-03-10";

beforeEach(() => {
	setNewYorkTime(MARCH_1_IN_NEW_YORK);
});

afterEach(() => {
	setSystemTime();
});

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	const sam = await signIn(t, { name: "Sam Student", role: "STUDENT" });
	const olive = await signIn(t, { name: "Olive Other", role: "STUDENT" });
	const pat = await signIn(t, { name: "Pat Placed", role: "STUDENT" });

	return { t, admin, sam, olive, pat };
}

describe("the pending signups queue", () => {
	test("students and signed-out visitors see nothing in the queue", async () => {
		const { t, admin, sam } = await setup();
		const eventId = await createEvent(t, admin.userId);
		await createSignup(t, { eventId, student: sam, status: "PENDING" });

		expect(await sam.as.query(api.approvals.listPendingSignups, {})).toEqual([]);
		expect(await t.query(api.approvals.listPendingSignups, {})).toEqual([]);
	});

	test("lists pending signups on upcoming events oldest first, leaving out scheduled ones and past events", async () => {
		const { t, admin, sam, olive, pat } = await setup();

		const lastWeek = await createEvent(t, admin.userId, {
			title: "Last Week's Fair",
			date: "2026-02-25",
		});

		const openHouse = await createEvent(t, admin.userId, { title: "Open House" });

		const careerFair = await createEvent(t, admin.userId, {
			title: "Career Fair",
			date: "2026-03-20",
		});

		await createSignup(t, { eventId: lastWeek, student: sam, status: "PENDING" });
		await createSignup(t, { eventId: careerFair, student: olive, status: "PENDING" });
		await createSignup(t, { eventId: openHouse, student: pat, status: "SCHEDULED" });
		await createSignup(t, { eventId: openHouse, student: sam, status: "PENDING" });

		const queue = await admin.as.query(api.approvals.listPendingSignups, {});

		expect(queue.map((row) => [row.studentName, row.event.title])).toEqual([
			["Olive Other", "Career Fair"],
			["Sam Student", "Open House"],
		]);
	});

	test("event managers see the same queue as admins", async () => {
		const { t, admin, sam } = await setup();

		const manager = await signIn(t, {
			name: "Mia Manager",
			role: "STUDENT",
			canManageEvents: true,
		});

		const eventId = await createEvent(t, admin.userId);
		await createSignup(t, { eventId, student: sam, status: "PENDING" });

		expect(
			(await manager.as.query(api.approvals.listPendingSignups, {})).map(
				(row) => row.studentName,
			),
		).toEqual(["Sam Student"]);
	});

	test("each row says how full the event is and whether approving fills it", async () => {
		const { t, admin, sam, olive, pat } = await setup();

		const threeSpots = await createEvent(t, admin.userId, {
			title: "Three Spots",
			spotsTotal: 3,
			spotsAvailable: 3,
		});

		const oneSpot = await createEvent(t, admin.userId, {
			title: "One Spot",
			spotsTotal: 1,
			spotsAvailable: 1,
		});

		await createSignup(t, { eventId: threeSpots, student: pat, status: "SCHEDULED" });
		await createSignup(t, { eventId: threeSpots, student: olive, status: "SCHEDULED" });
		await createSignup(t, { eventId: threeSpots, student: sam, status: "PENDING" });
		await createSignup(t, { eventId: oneSpot, student: pat, status: "SCHEDULED" });
		await createSignup(t, { eventId: oneSpot, student: sam, status: "PENDING" });

		const queue = await admin.as.query(api.approvals.listPendingSignups, {});

		expect(
			queue.map(({ event, spotsTotal, scheduledCount, wouldFill, isFull }) => ({
				title: event.title,
				spotsTotal,
				scheduledCount,
				wouldFill,
				isFull,
			})),
		).toEqual([
			{ title: "Three Spots", spotsTotal: 3, scheduledCount: 2, wouldFill: true, isFull: false },
			{ title: "One Spot", spotsTotal: 1, scheduledCount: 1, wouldFill: false, isFull: true },
		]);
	});

	test("a row names the class a slot overlaps on the event's date", async () => {
		const { t, admin } = await setup();
		await createSemester(t);
		const eventId = await createEvent(t, admin.userId, { date: TUESDAY_MARCH_10 });

		const inClass = await studentWithClasses(t, "Cora Class", [
			{ days: "TuTh", startTime: "10:30 am", endTime: "11:45 am" },
		]);

		const freeThatDay = await studentWithClasses(t, "Fran Free", [
			{ days: "MoWe", startTime: "10:30 am", endTime: "11:45 am" },
		]);

		const classLater = await studentWithClasses(t, "Lee Later", [
			{ days: "TuTh", startTime: "2:00 pm", endTime: "3:15 pm" },
		]);

		await createSignup(t, { eventId, student: inClass, status: "PENDING" });
		await createSignup(t, { eventId, student: freeThatDay, status: "PENDING" });
		await createSignup(t, { eventId, student: classLater, status: "PENDING" });

		const queue = await admin.as.query(api.approvals.listPendingSignups, {});

		expect(queue.map((row) => [row.studentName, row.impacts.at(0) ?? null])).toEqual([
			["Cora Class", { source: "class", startTime: "10:30", endTime: "11:00" }],
			["Fran Free", null],
			["Lee Later", null],
		]);
	});

	test("there is no class conflict on a holiday with no classes", async () => {
		const { t, admin } = await setup();
		await createSemester(t);
		const eventId = await createEvent(t, admin.userId, { date: TUESDAY_MARCH_10 });

		await t.run((ctx) =>
			ctx.db.insert("holidays", {
				date: TUESDAY_MARCH_10,
				name: "Spring Recess",
				semester: "Spring 2026",
				isMonday: false,
				scrapedAt: 0,
			}),
		);

		const student = await studentWithClasses(t, "Cora Class", [
			{ days: "TuTh", startTime: "10:30 am", endTime: "11:45 am" },
		]);

		await createSignup(t, { eventId, student, status: "PENDING" });

		const [row] = await admin.as.query(api.approvals.listPendingSignups, {});

		expect(row.impacts.at(0) ?? null).toBeNull();
	});
});

describe("the Today tiles", () => {
	test("students and signed-out visitors get no tiles", async () => {
		const { t, sam } = await setup();

		expect(await sam.as.query(api.approvals.getTodayTiles, {})).toBeNull();
		expect(await t.query(api.approvals.getTodayTiles, {})).toBeNull();
	});

	test("events needing staff are this week's events with open spots, from today through six days on", async () => {
		const { t, admin, pat } = await setup();

		await createEvent(t, admin.userId, { title: "Yesterday", date: "2026-02-28" });
		await createEvent(t, admin.userId, { title: "Today", date: "2026-03-01" });
		await createEvent(t, admin.userId, { title: "Saturday", date: "2026-03-07" });
		await createEvent(t, admin.userId, { title: "Next Sunday", date: "2026-03-08" });

		const fullSaturday = await createEvent(t, admin.userId, {
			title: "Full Saturday",
			date: "2026-03-07",
			spotsTotal: 1,
			spotsAvailable: 1,
		});

		await createSignup(t, { eventId: fullSaturday, student: pat, status: "SCHEDULED" });

		expect(await admin.as.query(api.approvals.getTodayTiles, {})).toMatchObject({
			eventsNeedingStaff: 2,
		});
	});

	test("students on shift today count each scheduled student once", async () => {
		setNewYorkTime("2026-03-10 09:00 New York");
		const { t, admin, sam, olive, pat } = await setup();
		await createSemester(t);

		await publishStaffSchedule(t, admin.userId, {
			shifts: [
				{ userId: sam.userId, dayOfWeek: 1, startTime: "09:00", endTime: "11:00" },
				{ userId: sam.userId, dayOfWeek: 1, startTime: "14:00", endTime: "16:00" },
				{ userId: olive.userId, dayOfWeek: 1, startTime: "12:00", endTime: "13:00" },
				{ userId: pat.userId, dayOfWeek: 2, startTime: "09:00", endTime: "11:00" },
			],
		});

		expect(await admin.as.query(api.approvals.getTodayTiles, {})).toMatchObject({
			studentsOnShiftToday: 2,
		});
	});

	test("nobody is on shift on a holiday", async () => {
		setNewYorkTime("2026-03-10 09:00 New York");
		const { t, admin, sam } = await setup();
		await createSemester(t);

		await publishStaffSchedule(t, admin.userId, {
			shifts: [{ userId: sam.userId, dayOfWeek: 1, startTime: "09:00", endTime: "11:00" }],
		});

		await t.run((ctx) =>
			ctx.db.insert("holidays", {
				date: TUESDAY_MARCH_10,
				name: "Spring Recess",
				semester: "Spring 2026",
				isMonday: false,
				scrapedAt: 0,
			}),
		);

		expect(await admin.as.query(api.approvals.getTodayTiles, {})).toMatchObject({
			studentsOnShiftToday: 0,
		});
	});
});

function statusOf(t: Backend, signupId: Id<"signups">) {
	return t.run(async (ctx) => (await ctx.db.get("signups", signupId))?.status);
}

describe("approving signups in bulk", () => {
	test("students cannot approve signups", async () => {
		const { t, admin, sam } = await setup();
		const eventId = await createEvent(t, admin.userId);
		const signupId = await createSignup(t, { eventId, student: sam, status: "PENDING" });

		expect(
			await rejectionOf(
				sam.as.mutation(api.approvals.approveSignups, { signupIds: [signupId] }),
			),
		).toContain("Event management access required");
	});

	test("approves in the order given and stops each event at capacity", async () => {
		const { t, admin, pat } = await setup();
		await createSemester(t);
		const sam = await studentWithClasses(t, "Sam Lee", []);
		const olive = await studentWithClasses(t, "Olive Park", []);

		const oneSpotLeft = await createEvent(t, admin.userId, {
			title: "One Spot Left",
			spotsTotal: 2,
			spotsAvailable: 2,
		});

		const roomy = await createEvent(t, admin.userId, {
			title: "Roomy", date: "2026-03-11",
			spotsTotal: 5,
			spotsAvailable: 5,
		});

		await createSignup(t, { eventId: oneSpotLeft, student: pat, status: "SCHEDULED" });

		const first = await createSignup(t, { eventId: oneSpotLeft, student: sam, status: "PENDING" });
		const second = await createSignup(t, { eventId: oneSpotLeft, student: olive, status: "PENDING" });
		const elsewhere = await createSignup(t, { eventId: roomy, student: sam, status: "PENDING" });

		expect(
			await admin.as.mutation(api.approvals.approveSignups, {
				signupIds: [first, first, elsewhere, second],
			}),
		).toEqual({ approved: [first, elsewhere], skipped: [{ signupId: first, reason: "missing" }, { signupId: second, reason: "full" }] });

		expect(await statusOf(t, first)).toBe("SCHEDULED");
		expect(await statusOf(t, second)).toBe("PENDING");

		expect(
			await t.run(async (ctx) => (await ctx.db.get("events", oneSpotLeft))?.spotsAvailable),
		).toBe(0);
	});

	test("skips signups on past events and signups that are gone or no longer pending", async () => {
		const { t, admin, sam, olive, pat } = await setup();

		const lastWeek = await createEvent(t, admin.userId, { date: "2026-02-25" });
		const upcoming = await createEvent(t, admin.userId);

		const past = await createSignup(t, { eventId: lastWeek, student: sam, status: "PENDING" });
		const gone = await createSignup(t, { eventId: upcoming, student: olive, status: "PENDING" });
		const scheduled = await createSignup(t, { eventId: upcoming, student: pat, status: "SCHEDULED" });

		await t.run((ctx) => ctx.db.delete("signups", gone));

		expect(
			await admin.as.mutation(api.approvals.approveSignups, {
				signupIds: [past, gone, scheduled],
			}),
		).toEqual({
			approved: [],
			skipped: [
				{ signupId: past, reason: "past" },
				{ signupId: gone, reason: "missing" },
				{ signupId: scheduled, reason: "missing" },
			],
		});

		expect(await statusOf(t, past)).toBe("PENDING");
	});
});

test("batch guidance keeps confirmed work separate per student and date", async () => {
	const { t, admin, sam, olive } = await setup();
	const eventId = await createEvent(t, admin.userId);
	const other = await createEvent(t, admin.userId);
	const later = await createEvent(t, admin.userId, { date: "2026-03-11" });
	await createSignup(t, { eventId: other, student: sam, status: "SCHEDULED", timeslots: [] });
	await createSignup(t, { eventId, student: sam, status: "PENDING" });
	await createSignup(t, { eventId, student: olive, status: "PENDING" });
	await createSignup(t, { eventId: later, student: sam, status: "PENDING" });
	const rows = await admin.as.query(api.approvals.listPendingSignups, {});

	expect(rows.map((row) => row.impacts)).toEqual([
		[{ source: "work", startTime: "10:00", endTime: "11:00" }], [], [],
	]);
});

test("bulk approval leaves unknown schedules and overlapping commitments for individual review", async () => {
	const { t, admin, sam } = await setup();
	await createSemester(t);
	const student = await studentWithClasses(t, "Ari Lee", []);
	const eventId = await createEvent(t, admin.userId);
	const other = await createEvent(t, admin.userId);
	const unknown = await createSignup(t, { eventId, student: sam, status: "PENDING" });
	const conflict = await createSignup(t, { eventId, student, status: "PENDING" });
	await createSignup(t, { eventId: other, student, status: "SCHEDULED" });
	expect(await admin.as.mutation(api.approvals.approveSignups, { signupIds: [unknown, conflict] })).toEqual({
		approved: [],
		skipped: [{ signupId: unknown, reason: "review" }, { signupId: conflict, reason: "review" }],
	});
	expect(await statusOf(t, conflict)).toBe("PENDING");
});

test("approving one event in a batch makes an overlapping request in the same batch ineligible", async () => {
	const { t, admin } = await setup();
	await createSemester(t);
	const student = await studentWithClasses(t, "Taylor Brooks", []);
	const first = await createSignup(t, { eventId: await createEvent(t, admin.userId), student, status: "PENDING" });
	const second = await createSignup(t, { eventId: await createEvent(t, admin.userId), student, status: "PENDING" });

	expect(await admin.as.mutation(api.approvals.approveSignups, { signupIds: [first, second] })).toEqual({
		approved: [first],
		skipped: [{ signupId: second, reason: "review" }],
	});
});
