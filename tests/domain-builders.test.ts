import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import {
	createEvent,
	createSemester,
	createSignup,
	newBackend,
	publishSchedule,
	rejectionOf,
	signIn,
	studentWithClasses,
} from "./support/convex";

afterEach(() => {
	setSystemTime();
});

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

	return { t, admin };
}

describe("a student with a class schedule", () => {
	test("takes the classes the caller describes, filling in the rest", async () => {
		const { t, admin } = await setup();
		await createSemester(t);

		const student = await studentWithClasses(t, "Tia Tuesday", [
			{ days: "Tu", startTime: "9:00 am", endTime: "10:00 am" },
		]);

		const publish = (dayOfWeek: number) =>
			publishSchedule(admin, {
				semester: "Spring 2026",
				shifts: [{ userId: student.userId, dayOfWeek, startTime: "09:00", endTime: "10:00" }],
			});

		expect(await rejectionOf(publish(1))).toContain("on Tuesday 09:00-10:00");
		await publish(0);
	});
});

describe("a signup in a given status", () => {
	test("a pending signup shows as pending and holds no spot", async () => {
		setNewYorkTime("2026-03-01 12:00 New York");
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const eventId = await createEvent(t, admin.userId);

		await createSignup(t, { eventId, student, status: "PENDING" });

		expect(await student.as.query(api.signups.isSignedUpForEvent, { eventId })).toMatchObject({
			status: "PENDING",
		});
		expect((await t.run((ctx) => ctx.db.get("events", eventId)))?.spotsAvailable).toBe(2);
	});

	test("a scheduled signup shows as scheduled and takes a spot", async () => {
		setNewYorkTime("2026-03-01 12:00 New York");
		const { t, admin } = await setup();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const eventId = await createEvent(t, admin.userId);

		await createSignup(t, { eventId, student, status: "SCHEDULED" });

		expect(await student.as.query(api.signups.isSignedUpForEvent, { eventId })).toMatchObject({
			status: "SCHEDULED",
		});
		expect((await t.run((ctx) => ctx.db.get("events", eventId)))?.spotsAvailable).toBe(1);
	});

	test("takes the time slot the caller picks, 10:00 to 11:00 by default", async () => {
		setNewYorkTime("2026-03-01 12:00 New York");
		const { t, admin } = await setup();
		const sam = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const olive = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		const eventId = await createEvent(t, admin.userId);

		await createSignup(t, { eventId, student: sam, status: "PENDING" });
		await createSignup(t, {
			eventId,
			student: olive,
			status: "PENDING",
			timeslots: [{ startTime: "12:00", endTime: "13:00" }],
		});

		expect(
			(await t.run((ctx) => ctx.db.query("signups").collect())).map((s) => [s.studentName, s.timeslots]),
		).toEqual([
			["Sam Student", [{ startTime: "10:00", endTime: "11:00" }]],
			["Olive Other", [{ startTime: "12:00", endTime: "13:00" }]],
		]);
	});
});
