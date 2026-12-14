import { afterEach, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import {
	newBackend,
	signIn,
	createSemester,
	createEvent,
	createSignup,
	publishSchedule,
	studentWithClasses,
} from "./support/convex";

afterEach(() => {
	setSystemTime();
});

test("only overlapping coworkers on published shifts appear across a closure, substitution and semester boundary", async () => {
	setNewYorkTime("2026-02-15 23:59 New York");
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await studentWithClasses(t, "Jordan Lee", []);
	const peer = await studentWithClasses(t, "Diego Torres", []);
	await createSemester(t, { endDate: "2026-02-17" });
	await createSemester(t, {
		semester: "Summer 2026",
		startDate: "2026-02-18",
		endDate: "2026-02-25",
	});
	const monday = { dayOfWeek: 0, startTime: "14:00", endTime: "17:00" };
	await publishSchedule(admin, {
		shifts: [
			{ ...monday, userId: student.userId },
			{ ...monday, userId: peer.userId, startTime: "15:00" },
		],
	});
	await publishSchedule(admin, {
		semester: "Summer 2026",
		shifts: [
			{ ...monday, userId: student.userId, dayOfWeek: 2 },
			{
				...monday,
				userId: peer.userId,
				dayOfWeek: 2,
				startTime: "17:00",
				endTime: "18:00",
			},
		],
	});
	await t.run(async (ctx) => {
		await Promise.all(
			(
				[
					["2026-02-16", false],
					["2026-02-17", true],
				] as const
			).map(([date, isSubstitution]) =>
				ctx.db.insert("holidays", {
					date,
					isSubstitution,
					isMonday: !isSubstitution,
					name: "Presidents Day",
					scrapedAt: 0,
				}),
			),
		);
	});

	const work = await student.as.query(api.upcomingWork.getMyUpcomingWork, {
		days: 4,
	});

	expect(work.items.map((item) => [item.date, item.coworkers])).toEqual([
		["2026-02-17", ["Diego"]],
		["2026-02-18", []],
	]);
	expect(work.next).toEqual(work.items[0]);

	setNewYorkTime("2026-02-16 09:00 New York");
	expect((await admin.as.query(api.approvals.getTodayTiles, {}))?.roster).toEqual([]);

	setNewYorkTime("2026-02-17 09:00 New York");
	const today = await admin.as.query(api.approvals.getTodayTiles, {});
	expect(today?.roster.map((shift) => shift.name)).toEqual(["Jordan Lee", "Diego Torres"]);
});

test("New York midnight starts the next day, skipping ended slots and pending requests for next up", async () => {
	setNewYorkTime("2026-03-09 23:59 New York");
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await signIn(t, { name: "Jordan Lee", role: "STUDENT" });
	const peer = await signIn(t, { name: "Nora Brown", role: "STUDENT" });
	const eventId = await createEvent(t, admin.userId);
	const pending = await createEvent(t, admin.userId, { title: "Panel" });
	await createSignup(t, {
		student,
		eventId: pending,
		status: "PENDING",
		timeslots: [{ startTime: "11:15", endTime: "11:45" }],
	});
	await createSignup(t, {
		student,
		eventId,
		status: "SCHEDULED",
		timeslots: [
			{ startTime: "10:00", endTime: "11:00" },
			{ startTime: "12:00", endTime: "13:00" },
		],
	});
	await createSignup(t, {
		student: peer,
		eventId,
		status: "SCHEDULED",
		timeslots: [{ startTime: "12:30", endTime: "14:00" }],
	});

	const query = () =>
		student.as.query(api.upcomingWork.getMyUpcomingWork, { days: 1 });

	expect((await query()).next).toBeNull();
	setNewYorkTime("2026-03-10 00:00 New York");
	expect((await query()).next?.startTime).toBe("10:00");
	setNewYorkTime("2026-03-10 11:00 New York");
	const result = await query();
	expect(result.items.map((item) => item.startTime)).toEqual(["11:15", "12:00"]);
	expect(result.next).toMatchObject({
		title: "Open House",
		startTime: "12:00",
		coworkers: ["Nora"],
	});
});

test("event fit clips class and confirmed work to the event and ignores pending and adjacent work", async () => {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await studentWithClasses(t, "Jordan Lee", [{}, { dates: "1/20 - 2/28" }]);
	await createSemester(t);
	const date = "2026-03-09";
	const eventId = await createEvent(t, admin.userId, { date, startTime: "13:00", endTime: "16:00" });
	const other = await createEvent(t, admin.userId, { date, startTime: "13:00", endTime: "17:00" });
	await createSignup(t, { student, eventId: other, status: "SCHEDULED", timeslots: [
		{ startTime: "15:30", endTime: "16:30" },
		{ startTime: "16:30", endTime: "17:00" },
	] });
	await createSignup(t, { student, eventId, status: "SCHEDULED", timeslots: [] });
	const pending = await createEvent(t, admin.userId, { date, startTime: "13:00", endTime: "16:00" });
	await createSignup(t, { student, eventId: pending, status: "PENDING", timeslots: [] });
	await publishSchedule(admin, { shifts: [
		{ userId: student.userId, dayOfWeek: 0, startTime: "16:00", endTime: "17:00" },
	] });
	expect(await student.as.query(api.upcomingWork.getMyEventFit, { eventId })).toEqual({
		scheduleKnown: true,
		overlaps: [
			{ source: "class", startTime: "13:00", endTime: "13:45" },
			{ source: "work", startTime: "15:30", endTime: "16:00" },
		],
	});
	expect(await admin.as.query(api.upcomingWork.getMyEventFit, { eventId })).toBeNull();
});

test("a missing schedule stays unknown even when preferences are available", async () => {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await signIn(t, { name: "Jordan Lee", role: "STUDENT" });
	await createSemester(t);
	const eventId = await createEvent(t, admin.userId, { date: "2026-03-10", startTime: "09:00", endTime: "11:00" });
	const fit = () => student.as.query(api.upcomingWork.getMyEventFit, { eventId });
	expect(await fit()).toEqual({ scheduleKnown: false, overlaps: [] });
	const open = { isFullDayOff: false, timeBlocks: [] };
	await t.run((ctx) => ctx.db.patch("users", student.userId, {
		preferences: { schedule: { "Spring 2026": {
			monday: open, tuesday: { ...open, isFullDayOff: true }, wednesday: open,
			thursday: open, friday: open,
		} } },
	}));
	expect(await fit()).toEqual({ scheduleKnown: false, overlaps: [
		{ source: "preference", startTime: "09:00", endTime: "11:00" },
	] });
	const peer = await studentWithClasses(t, "Sam Park");
	expect(await peer.as.query(api.upcomingWork.getMyEventFit, { eventId })).toEqual({
		scheduleKnown: true, overlaps: [],
	});
});

test("a Tuesday substitution follows Monday classes and shifts while preferences follow Tuesday", async () => {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await studentWithClasses(t, "Jordan Lee");
	await createSemester(t);
	const date = "2026-02-17";
	const eventId = await createEvent(t, admin.userId, { date, startTime: "12:00", endTime: "15:00" });
	await publishSchedule(admin, { shifts: [
		{ userId: student.userId, dayOfWeek: 0, startTime: "14:00", endTime: "16:00" },
	] });
	const open = { isFullDayOff: false, timeBlocks: [] };
	await t.run(async (ctx) => {
		await ctx.db.insert("holidays", {
			date, isSubstitution: true, isMonday: false, name: "Monday schedule", scrapedAt: 0,
		});
		await ctx.db.patch("users", student.userId, {
			preferences: { schedule: { "Spring 2026": {
				monday: open, tuesday: { ...open, timeBlocks: [{ start: "11:30", end: "12:15" }] },
				wednesday: open, thursday: open, friday: open,
			} } },
		});
	});
	expect(await student.as.query(api.upcomingWork.getMyEventFit, { eventId })).toEqual({
		scheduleKnown: true,
		overlaps: [
			{ source: "preference", startTime: "12:00", endTime: "12:15" },
			{ source: "class", startTime: "12:30", endTime: "13:45" },
			{ source: "work", startTime: "14:00", endTime: "15:00" },
		],
	});
});

test("the fit filter only offers open, unrequested whole events with known availability and counts what blocks the rest", async () => {
	setNewYorkTime("2026-03-09 07:00 New York");
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await studentWithClasses(t, "Jordan Lee");
	await createSemester(t);
	const date = "2026-03-09";
	const clear = await createEvent(t, admin.userId, { date, startTime: "09:00", endTime: "12:30" });
	await createEvent(t, admin.userId, { date, startTime: "12:00", endTime: "14:00" });
	await createEvent(t, admin.userId, { date, spotsAvailable: 0 });
	const pending = await createEvent(t, admin.userId, { date, startTime: "08:00", endTime: "09:00" });
	await createSignup(t, { student, eventId: pending, status: "PENDING" });
	const query = api.upcomingWork.listMyFits;
	expect(await student.as.query(query, {})).toEqual({
		ids: [clear], unknown: false, blocked: { class: 1, preference: 0, work: 0 },
	});
	const peer = await signIn(t, { name: "Sam Park", role: "STUDENT" });
	expect(await peer.as.query(query, {})).toEqual({
		ids: [], unknown: true, blocked: { class: 0, preference: 0, work: 0 },
	});
	expect(await admin.as.query(query, {})).toBeNull();
});
