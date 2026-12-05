import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { newBackend, signIn, rejectionOf } from "./support/convex";

// Sam has class Mon/Wed 12:30–1:45 pm.
const classSchedule = [
	{ days: "MoWe", startTime: "12:30 pm", endTime: "1:45 pm", dates: "1/20 - 5/6" },
];

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

	const student = await signIn(t, {
		name: "Sam Student",
		role: "STUDENT",
		classSchedule,
	});

	return { t, admin, student };
}

afterEach(() => {
	setSystemTime();
});

describe("publishing a staff schedule", () => {
	test("publishes shifts that admins see by semester", async () => {
		const { admin, student } = await setup();

		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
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
		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
			semester: "Spring 2026",
			shifts: [{ ...shift, startTime: "09:00" }],
		});

		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
			semester: "Spring 2026",
			shifts: [{ ...shift, startTime: "10:00" }],
		});

		const schedule = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(schedule?.shifts.map((s) => s.startTime)).toEqual(["10:00"]);
	});

	test("rejects shifts that overlap the student's classes", async () => {
		const { admin, student } = await setup();
		expect(await rejectionOf(
			admin.as.mutation(api.schedule.schedule.publishSchedule, {
				semester: "Spring 2026",
				shifts: [
					{ userId: student.userId, dayOfWeek: 2, startTime: "13:00", endTime: "15:00" },
				],
			}),
		)).toContain(
			"Shift conflicts with class time for Sam Student on Wednesday 13:00-15:00",
		);
	});

	test("allows shifts that touch but do not overlap a class", async () => {
		const { admin, student } = await setup();
		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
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

	test("rejects weekend days and non-student staff", async () => {
		const { admin, student } = await setup();

		const publish = (userId: typeof student.userId, dayOfWeek: number) =>
			admin.as.mutation(api.schedule.schedule.publishSchedule, {
				semester: "Spring 2026",
				shifts: [{ userId, dayOfWeek, startTime: "09:00", endTime: "10:00" }],
			});

		expect(await rejectionOf(publish(student.userId, 5))).toContain("Invalid dayOfWeek: 5");
		expect(await rejectionOf(publish(admin.userId, 0))).toContain(
			"Shifts can only be assigned to active students",
		);
	});

	test("students cannot publish or view the admin schedule", async () => {
		const { student } = await setup();
		expect(await rejectionOf(
			student.as.mutation(api.schedule.schedule.publishSchedule, {
				semester: "Spring 2026",
				shifts: [],
			}),
		)).toContain("Admin access required");
		expect(
			await student.as.query(api.schedule.schedule.getScheduleForSemester, {
				semester: "Spring 2026",
			}),
		).toBeNull();
	});
});

async function publishedShift() {
	const ctx = await setup();
	await ctx.admin.as.mutation(api.schedule.schedule.publishSchedule, {
		semester: "Spring 2026",
		shifts: [
			{ userId: ctx.student.userId, dayOfWeek: 1, startTime: "09:00", endTime: "11:00" },
		],
	});

	const schedule = await ctx.admin.as.query(
		api.schedule.schedule.getScheduleForSemester,
		{ semester: "Spring 2026" },
	);

	if (!schedule) throw new Error("schedule was not published");

	return { ...ctx, schedule, shiftId: schedule.shifts[0]._id };
}

describe("editing individual shifts", () => {
	test("moving a shift onto a class day is rejected", async () => {
		const { admin, shiftId } = await publishedShift();
		expect(await rejectionOf(
			admin.as.mutation(api.schedule.schedule.updateShift, {
				shiftId,
				dayOfWeek: 0,
				startTime: "12:00",
				endTime: "13:00",
			}),
		)).toContain("Shift conflicts with class time for Sam Student on Monday");
	});

	test("moving a shift to a free slot keeps its other fields", async () => {
		const { admin, shiftId } = await publishedShift();
		await admin.as.mutation(api.schedule.schedule.updateShift, {
			shiftId,
			dayOfWeek: 0,
		});

		const schedule = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(schedule?.shifts[0]).toMatchObject({
			dayOfWeek: 0,
			startTime: "09:00",
			endTime: "11:00",
		});
	});

	test("every shift edit path rejects weekends, bad formats, and backwards times", async () => {
		const { admin, student, schedule, shiftId } = await publishedShift();

		const add = (dayOfWeek: number, startTime: string, endTime: string) =>
			rejectionOf(
				admin.as.mutation(api.schedule.schedule.addShift, {
					scheduleId: schedule._id,
					userId: student.userId,
					dayOfWeek,
					startTime,
					endTime,
				}),
			);

		expect(await add(5, "09:00", "10:00")).toContain("Invalid dayOfWeek: 5");
		// Unpadded hours would otherwise sort after "12:30" and dodge the class check.
		expect(await add(0, "9:00", "13:00")).toContain("Invalid shift time: 9:00");
		expect(await add(1, "11:00", "10:00")).toContain(
			"Shift must end after it starts",
		);
		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.schedule.updateShift, {
					shiftId,
					dayOfWeek: 6,
				}),
			),
		).toContain("Invalid dayOfWeek: 6");
		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.schedule.publishSchedule, {
					semester: "Spring 2026",
					shifts: [
						{ userId: student.userId, dayOfWeek: 0, startTime: "9:00", endTime: "13:00" },
					],
				}),
			),
		).toContain("Invalid shift time: 9:00");
	});

	test("adding and deleting shifts updates the schedule", async () => {
		const { admin, student, schedule, shiftId } = await publishedShift();
		await admin.as.mutation(api.schedule.schedule.addShift, {
			scheduleId: schedule._id,
			userId: student.userId,
			dayOfWeek: 3,
			startTime: "15:00",
			endTime: "17:00",
		});
		await admin.as.mutation(api.schedule.schedule.deleteShift, { shiftId });

		const after = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(after?.shifts.map((s) => [s.dayOfWeek, s.startTime])).toEqual([
			[3, "15:00"],
		]);
	});
});

describe("student schedule view", () => {
	test("students see the current semester, their own shifts flagged, and its holidays", async () => {
		setSystemTime(new Date("2026-03-02T15:00:00Z"));
		const { t, admin, student } = await setup();
		const coworker = await signIn(t, { name: "Cara Coworker", role: "STUDENT" });
		await t.run(async (ctx) => {
			await ctx.db.insert("semesters", {
				semester: "Spring 2026",
				startDate: "2026-01-20",
				endDate: "2026-05-06",
				createdAt: 0,
			});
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
		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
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
	await t.run(async (ctx) => {
		await ctx.db.insert("semesters", {
			semester: "Spring 2026",
			startDate: "2026-01-20",
			endDate: "2026-05-06",
			createdAt: 0,
		});
		await ctx.db.insert("semesters", {
			semester: "Fall 2026",
			startDate: "2026-09-02",
			endDate: "2026-12-10",
			createdAt: 0,
		});
	});

	const springClass = (dates: string) =>
		signIn(t, {
			name: `Student ${dates}`,
			role: "STUDENT",
			classSchedule: [{ ...classSchedule[0], dates }],
		});

	return { t, admin, springClass };
}

describe("class conflicts follow the class's dates", () => {
	const overClass = { dayOfWeek: 0, startTime: "12:00", endTime: "13:00" };

	test("a spring class does not block shifts in the fall", async () => {
		const { admin, springClass } = await setupSemesters();

		const students = await Promise.all(
			["1/20 - 5/6", "01/20/2026 - 05/06/2026"].map((dates) => springClass(dates)),
		);

		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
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
				admin.as.mutation(api.schedule.schedule.publishSchedule, {
					semester: "Spring 2026",
					shifts: [{ userId: student.userId, ...overClass }],
				}),
			),
			rejectionOf(
				admin.as.mutation(api.schedule.schedule.publishSchedule, {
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

		const online = await signIn(t, {
			name: "Olive Online",
			role: "STUDENT",
			classSchedule: [{ days: "MoWe", startTime: "TBA", endTime: "TBA", dates: "" }],
		});

		const morning = await signIn(t, {
			name: "Max Morning",
			role: "STUDENT",
			classSchedule: [{ days: "Mo", startTime: "9:00", endTime: "10:00", dates: "" }],
		});

		const shift = { dayOfWeek: 0, startTime: "09:30", endTime: "11:00" };

		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
			semester: "Spring 2026",
			shifts: [{ userId: online.userId, ...shift }],
		});
		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.schedule.publishSchedule, {
					semester: "Spring 2026",
					shifts: [{ userId: morning.userId, ...shift }],
				}),
			),
		).toContain("Shift conflicts with class time for Max Morning");
	});
});
