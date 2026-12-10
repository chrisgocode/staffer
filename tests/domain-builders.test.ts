import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import {
	createEvent,
	createSemester,
	createSignup,
	newBackend,
	publishStaffSchedule,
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

describe("a semester", () => {
	test("is Spring 2026 unless told otherwise", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const { t } = await setup();
		await createSemester(t);
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		const view = await student.as.query(api.schedule.schedule.getStudentSchedule, {});

		expect(view.visibleSemesters).toEqual([
			{ semester: "Spring 2026", startDate: "2026-01-20", endDate: "2026-05-06" },
		]);
	});

	test("takes its name and dates from the caller", async () => {
		setNewYorkTime("2026-10-01 10:00 New York");
		const { t } = await setup();
		await createSemester(t, {
			semester: "Fall 2026",
			startDate: "2026-09-02",
			endDate: "2026-12-10",
		});
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		const view = await student.as.query(api.schedule.schedule.getStudentSchedule, {});

		expect(view.visibleSemesters).toEqual([
			{ semester: "Fall 2026", startDate: "2026-09-02", endDate: "2026-12-10" },
		]);
	});
});

describe("a student with a class schedule", () => {
	test("has a Monday and Wednesday lunchtime class by default", async () => {
		const { t, admin } = await setup();
		await createSemester(t);
		const student = await studentWithClasses(t, "Sam Student");

		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.schedule.publishSchedule, {
					semester: "Spring 2026",
					shifts: [
						{ userId: student.userId, dayOfWeek: 2, startTime: "13:00", endTime: "15:00" },
					],
				}),
			),
		).toContain("Shift conflicts with class time for Sam Student on Wednesday 13:00-15:00");
	});

	test("takes the classes the caller describes, filling in the rest", async () => {
		const { t, admin } = await setup();
		await createSemester(t);

		const student = await studentWithClasses(t, "Tia Tuesday", [
			{ days: "Tu", startTime: "9:00 am", endTime: "10:00 am" },
		]);

		const publish = (dayOfWeek: number) =>
			admin.as.mutation(api.schedule.schedule.publishSchedule, {
				semester: "Spring 2026",
				shifts: [{ userId: student.userId, dayOfWeek, startTime: "09:00", endTime: "10:00" }],
			});

		expect(await rejectionOf(publish(1))).toContain("on Tuesday 09:00-10:00");
		await publish(0);
	});
});

describe("a published staff schedule", () => {
	test("is the active schedule its semester's admins and students see", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const { t, admin } = await setup();
		await createSemester(t);
		const student = await studentWithClasses(t, "Sam Student");

		await publishStaffSchedule(t, admin.userId, {
			shifts: [{ userId: student.userId, dayOfWeek: 1, startTime: "09:00", endTime: "11:00" }],
		});

		const adminView = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester: "Spring 2026",
		});

		expect(adminView?.shifts.map((s) => [s.userName, s.dayOfWeek, s.startTime, s.endTime])).toEqual([
			["Sam Student", 1, "09:00", "11:00"],
		]);

		const studentView = await student.as.query(api.schedule.schedule.getStudentSchedule, {});
		expect(studentView.selectedSemester).toBe("Spring 2026");
		expect(studentView.schedule?.shifts.map((s) => s.isCurrentUser)).toEqual([true]);
	});

	test("belongs to the semester the caller names", async () => {
		const { t, admin } = await setup();
		const student = await studentWithClasses(t, "Sam Student");

		await publishStaffSchedule(t, admin.userId, {
			semester: "Fall 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "10:00" }],
		});

		const fall = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester: "Fall 2026",
		});

		const spring = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester: "Spring 2026",
		});

		expect(fall?.shifts).toHaveLength(1);
		expect(spring).toBeNull();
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
