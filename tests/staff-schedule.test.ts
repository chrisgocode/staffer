import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import {
	createSemester,
	newBackend,
	publishSchedule,
	rejectionOf,
	signIn,
	studentWithClasses,
} from "./support/convex";

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

	const student = await studentWithClasses(t, "Sam Student");

	return { t, admin, student };
}

afterEach(() => {
	setSystemTime();
});

describe("publishing a staff schedule", () => {
	test("publishes shifts that admins see by semester", async () => {
		const { admin, student } = await setup();

		await publishSchedule(admin, {
			semester: "Spring 2026",
			shifts: [
				{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "12:00" },
				{ userId: student.userId, dayOfWeek: 1, startTime: "12:30", endTime: "14:00" },
			],
		});

		const schedule = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(
			schedule?.shifts.map(({ userName, dayOfWeek, startTime, endTime }) => ({
				userName,
				dayOfWeek,
				startTime,
				endTime,
			})),
		).toEqual([
			{ userName: "Sam Student", dayOfWeek: 0, startTime: "09:00", endTime: "12:00" },
			{ userName: "Sam Student", dayOfWeek: 1, startTime: "12:30", endTime: "14:00" },
		]);
	});

	test("republishing replaces the previous schedule for that semester", async () => {
		const { admin, student } = await setup();
		const shift = { userId: student.userId, dayOfWeek: 4, endTime: "12:00" };
		await publishSchedule(admin, {
			semester: "Spring 2026",
			shifts: [{ ...shift, startTime: "09:00" }],
		});

		await publishSchedule(admin, {
			semester: "Spring 2026",
			shifts: [{ ...shift, startTime: "10:00" }],
		});

		const schedule = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(schedule?.shifts.map((s) => s.startTime)).toEqual(["10:00"]);
	});

	test("allows shifts that touch but do not overlap a class", async () => {
		const { admin, student } = await setup();
		await publishSchedule(admin, {
			semester: "Spring 2026",
			shifts: [
				{ userId: student.userId, dayOfWeek: 0, startTime: "11:00", endTime: "12:30" },
				{ userId: student.userId, dayOfWeek: 2, startTime: "13:45", endTime: "15:00" },
			],
		});

		const schedule = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(schedule?.shifts).toHaveLength(2);
	});

	test("students cannot publish or view the admin schedule", async () => {
		const { student } = await setup();
		expect(await rejectionOf(
			student.as.mutation(api.schedule.drafts.publishScheduleDraft, {
				semester: "Spring 2026",
			}),
		)).toContain("Admin access required");
		expect(
			await student.as.query(api.schedule.schedule.getScheduleForSemester, {
				semester: "Spring 2026",
			}),
		).toBeNull();
	});
});

describe("student schedule view", () => {
	test("students see the current semester, their own shifts flagged, and its holidays", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const { t, admin, student } = await setup();
		const coworker = await signIn(t, { name: "Cara Coworker", role: "STUDENT" });
		await createSemester(t);
		await t.run(async (ctx) => {
			await ctx.db.insert("holidays", {
				date: "2026-03-09",
				name: "Spring Recess",
				isMonday: true,
				scrapedAt: 0,
			});
			await ctx.db.insert("holidays", {
				date: "2026-06-01",
				name: "Out of semester",
				isMonday: true,
				scrapedAt: 0,
			});
		});
		await publishSchedule(admin, {
			semester: "Spring 2026",
			shifts: [
				{ userId: student.userId, dayOfWeek: 1, startTime: "09:00", endTime: "11:00" },
				{ userId: coworker.userId, dayOfWeek: 1, startTime: "11:00", endTime: "13:00" },
			],
		});

		const view = await student.as.query(api.schedule.schedule.getStudentSchedule, {});

		expect(view.selectedSemester).toBe("Spring 2026");
		expect(view.visibleSemesters).toEqual([
			{ semester: "Spring 2026", startDate: "2026-01-20", endDate: "2026-05-06" },
		]);
		expect(view.schedule?.shifts.map((s) => [s.userName, s.isCurrentUser])).toEqual([
			["Sam Student", true],
			["Cara Coworker", false],
		]);
		expect(view.holidays).toEqual([
			{ date: "2026-03-09", name: "Spring Recess", isSubstitution: false },
		]);
		expect(await rejectionOf(
			student.as.query(api.schedule.schedule.getStudentSchedule, {
				semester: "Fall 2026",
			}),
		)).toContain("This semester is not available");
	});

	test("admins only see students with active grants as staff", async () => {
		const { t, admin } = await setup();
		await signIn(t, { name: "Rae Revoked", role: "STUDENT", status: "REVOKED" });

		const staff = await admin.as.query(api.schedule.schedule.getStaffMembers, {});
		expect(staff.map((s) => s.name)).toEqual(["Sam Student"]);
	});
});

async function setupSemesters() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	await createSemester(t);
	await createSemester(t, {
		semester: "Fall 2026",
		startDate: "2026-09-02",
		endDate: "2026-12-10",
	});

	const springClass = (dates: string) =>
		studentWithClasses(t, `Student ${dates}`, [{ dates }]);

	return { t, admin, springClass };
}

describe("class conflicts follow the class's dates", () => {
	const overClass = { dayOfWeek: 0, startTime: "12:00", endTime: "13:00" };

	test("a spring class does not block shifts in the fall", async () => {
		const { admin, springClass } = await setupSemesters();

		const students = await Promise.all(
			["1/20 - 5/6", "01/20/2026 - 05/06/2026"].map((dates) => springClass(dates)),
		);

		await publishSchedule(admin, {
			semester: "Fall 2026",
			shifts: students.map((student) => ({ userId: student.userId, ...overClass })),
		});

		const fall = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester: "Fall 2026",
		});

		expect(fall?.shifts).toHaveLength(2);
	});

	test("the class still blocks its own semester, and unreadable dates block everywhere", async () => {
		const { admin, springClass } = await setupSemesters();

		const [student, unknownDates] = await Promise.all([
			springClass("1/20 - 5/6"),
			springClass("TBA"),
		]);

		const errors = await Promise.all([
			rejectionOf(
				publishSchedule(admin, {
					semester: "Spring 2026",
					shifts: [{ userId: student.userId, ...overClass }],
				}),
			),
			rejectionOf(
				publishSchedule(admin, {
					semester: "Fall 2026",
					shifts: [{ userId: unknownDates.userId, ...overClass }],
				}),
			),
		]);

		expect(errors.map((error) => error.includes("conflicts with class time"))).toEqual([
			true,
			true,
		]);
	});
});

describe("class times", () => {
	test("classes without a meeting time block nothing; 24-hour times still block", async () => {
		const t = newBackend();
		const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

		const online = await studentWithClasses(t, "Olive Online", [
			{ startTime: "TBA", endTime: "TBA", dates: "" },
		]);

		const morning = await studentWithClasses(t, "Max Morning", [
			{ days: "Mo", startTime: "9:00", endTime: "10:00", dates: "" },
		]);

		const shift = { dayOfWeek: 0, startTime: "09:30", endTime: "11:00" };

		await publishSchedule(admin, {
			semester: "Spring 2026",
			shifts: [{ userId: online.userId, ...shift }],
		});
		expect(
			await rejectionOf(
				publishSchedule(admin, {
					semester: "Spring 2026",
					shifts: [{ userId: morning.userId, ...shift }],
				}),
			),
		).toContain("Shift conflicts with class time for Max Morning");
	});
});

test("a linked shift opens its published semester without exposing hidden semesters", async () => {
	setNewYorkTime("2026-03-01 12:00 New York");
	const { t, admin, student } = await setup();
	await createSemester(t);
	await createSemester(t, { semester: "Summer 2026", startDate: "2026-05-10", endDate: "2026-08-14" });
	await publishSchedule(admin, {
		semester: "Summer 2026",
		shifts: [{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "12:00" }],
	});
	const linked = await student.as.query(api.schedule.schedule.getStudentSchedule, { date: "2026-05-11" });
	expect(linked.selectedSemester).toBe("Summer 2026");
	const fallback = await student.as.query(api.schedule.schedule.getStudentSchedule, { date: "2027-01-11" });
	expect(fallback.selectedSemester).toBe("Spring 2026");
});
