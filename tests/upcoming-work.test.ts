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
