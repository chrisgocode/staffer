import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { getConvexErrorMessage } from "../lib/convex-error";
import { setNewYorkTime } from "./support/clock";
import {
	createSemester,
	newBackend,
	publishSchedule,
	publishStaffSchedule,
	rejectionOf,
	signIn,
	studentWithClasses,
} from "./support/convex";

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	const student = await studentWithClasses(t, "Sam Student");
	await createSemester(t);

	return { t, admin, student };
}

afterEach(() => {
	setSystemTime();
});

const mondayMorning = { dayOfWeek: 0, startTime: "09:00", endTime: "11:00" };

test("a large roster's schedule loads for the admin and for students", async () => {
	setNewYorkTime("2026-03-01 12:00 New York");
	const t = newBackend({ transactionLimits: true });
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	await createSemester(t);

	const students = await Promise.all(Array.from({ length: 120 }, (_, index) =>
		studentWithClasses(t, `Student ${index}`, Array.from({ length: 100 }, () => ({}))),
	));

	await publishStaffSchedule(t, admin.userId, {
		shifts: students.flatMap(({ userId }) =>
			[0, 1, 2, 3, 4].flatMap((dayOfWeek) => [
				{ userId, dayOfWeek, startTime: "09:00", endTime: "10:00" },
				{ userId, dayOfWeek, startTime: "10:00", endTime: "11:00" },
				{ userId, dayOfWeek, startTime: "15:00", endTime: "16:00" },
				{ userId, dayOfWeek, startTime: "16:00", endTime: "17:00" },
			]),
		),
	});

	const forAdmin = await admin.as.query(api.schedule.schedule.getScheduleForSemester, { semester: "Spring 2026" });
	const forStudent = await students[0].as.query(api.schedule.schedule.getStudentSchedule, {});

	expect(forAdmin?.shifts).toHaveLength(2400);
	expect(new Set(forAdmin?.shifts.map((shift) => shift.userName)).size).toBe(120);
	expect(forStudent.schedule?.shifts.filter((shift) => shift.isCurrentUser)).toHaveLength(20);
});

describe("saving a schedule draft", () => {
	test("the first save creates a draft and leaves the published schedule as students see it", async () => {
		const { t, admin, student } = await setup();
		await publishStaffSchedule(t, admin.userId, {
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [
				{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "11:00" },
				{ userId: student.userId, dayOfWeek: 3, startTime: "14:00", endTime: "16:00" },
			],
		});

		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, {
			semester: "Spring 2026",
		});

		const published = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(draft?.shifts.map((s) => [s.userName, s.dayOfWeek, s.startTime])).toEqual([
			["Sam Student", 0, "09:00"],
			["Sam Student", 3, "14:00"],
		]);
		expect(published?.shifts.map((s) => [s.dayOfWeek, s.startTime])).toEqual([[0, "09:00"]]);
	});

	test("there is no draft until someone saves one", async () => {
		const { admin } = await setup();

		expect(
			await admin.as.query(api.schedule.drafts.getScheduleDraft, {
				semester: "Spring 2026",
			}),
		).toBeNull();
	});

	test("a draft says who saved it last and when", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const { t, admin, student } = await setup();
		const other = await signIn(t, { name: "Alex Admin", role: "ADMIN" });

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});
		setNewYorkTime("2026-03-02 10:05 New York");
		await other.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [],
		});

		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, {
			semester: "Spring 2026",
		});

		expect(draft?.updatedByName).toBe("Alex Admin");
		expect(draft?.updatedAt).toBe(Date.parse("2026-03-02T15:05:00Z"));
	});

	test("saving again replaces the draft's shifts, so the last save wins", async () => {
		const { t, admin, student } = await setup();
		const other = await signIn(t, { name: "Alex Admin", role: "ADMIN" });
		await publishStaffSchedule(t, admin.userId, { shifts: [] });

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});
		await other.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 4, startTime: "10:00", endTime: "12:00" }],
		});

		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, {
			semester: "Spring 2026",
		});

		const schedules = await t.run((ctx) => ctx.db.query("staffSchedules").collect());

		expect(draft?.shifts.map((s) => [s.dayOfWeek, s.startTime])).toEqual([[4, "10:00"]]);
		expect(schedules.filter((s) => s.status === "DRAFT")).toHaveLength(1);
	});

	test("a draft can be saved before anything has been published", async () => {
		const { admin, student } = await setup();

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});

		expect(
			await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
				semester: "Spring 2026",
			}),
		).toBeNull();
	});
});

describe("saving a draft checks shifts like publishing does", () => {
	test("rejects shifts that overlap the student's classes", async () => {
		const { admin, student } = await setup();

		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
					semester: "Spring 2026",
					shifts: [{ userId: student.userId, dayOfWeek: 2, startTime: "13:00", endTime: "15:00" }],
				}),
			),
		).toContain("Shift conflicts with class time for Sam Student on Wednesday 13:00-15:00");
	});

	test("the refusal is worded for the admin to read", async () => {
		const { admin, student } = await setup();

		let refusal = "";

		try {
			await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
				semester: "Spring 2026",
				shifts: [{ userId: student.userId, dayOfWeek: 2, startTime: "13:00", endTime: "15:00" }],
			});
		} catch (error) {
			refusal = getConvexErrorMessage(error, "Could not save your changes");
		}

		expect(refusal).toBe("Shift conflicts with class time for Sam Student on Wednesday 13:00-15:00");
	});

	test("rejects weekends, bad formats and backwards times", async () => {
		const { admin, student } = await setup();

		const save = (dayOfWeek: number, startTime: string, endTime: string) =>
			rejectionOf(
				admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
					semester: "Spring 2026",
					shifts: [{ userId: student.userId, dayOfWeek, startTime, endTime }],
				}),
			);

		expect(await save(5, "09:00", "10:00")).toContain("Invalid dayOfWeek: 5");
		expect(await save(0, "9:00", "13:00")).toContain("Invalid shift time: 9:00");
		expect(await save(1, "11:00", "10:00")).toContain("Shift must end after it starts");
	});

	test("rejects shifts for people who are not active students", async () => {
		const { admin } = await setup();

		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
					semester: "Spring 2026",
					shifts: [{ userId: admin.userId, ...mondayMorning }],
				}),
			),
		).toContain("Shifts can only be assigned to active students");
	});

	test("a rejected save leaves the existing draft as it was", async () => {
		const { admin, student } = await setup();
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});

		await rejectionOf(
			admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
				semester: "Spring 2026",
				shifts: [{ userId: student.userId, dayOfWeek: 9, startTime: "09:00", endTime: "10:00" }],
			}),
		);

		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, {
			semester: "Spring 2026",
		});

		expect(draft?.shifts.map((s) => s.dayOfWeek)).toEqual([0]);
	});
});

describe("who can see and change a draft", () => {
	test("students cannot save a draft, read one, or see its shifts on their schedule", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const { admin, student } = await setup();
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});

		expect(
			await rejectionOf(
				student.as.mutation(api.schedule.drafts.saveScheduleDraft, {
					semester: "Spring 2026",
					shifts: [],
				}),
			),
		).toContain("Admin access required");
		expect(
			await student.as.query(api.schedule.drafts.getScheduleDraft, {
				semester: "Spring 2026",
			}),
		).toBeNull();

		const view = await student.as.query(api.schedule.schedule.getStudentSchedule, {});

		expect(view.schedule).toBeNull();
	});
});

describe("publishing a draft", () => {
	test("replaces the semester's published schedule in one step and the draft is gone", async () => {
		const { t, admin, student } = await setup();
		await publishStaffSchedule(t, admin.userId, {
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 4, startTime: "10:00", endTime: "12:00" }],
		});

		await admin.as.mutation(api.schedule.drafts.publishScheduleDraft, {
			semester: "Spring 2026",
		});

		const published = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		expect(published?.shifts.map((s) => [s.dayOfWeek, s.startTime])).toEqual([[4, "10:00"]]);
		expect(
			await admin.as.query(api.schedule.drafts.getScheduleDraft, { semester: "Spring 2026" }),
		).toBeNull();
	});

	test("the old published schedule is superseded and keeps its shifts", async () => {
		const { t, admin, student } = await setup();

		const oldScheduleId = await publishStaffSchedule(t, admin.userId, {
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [],
		});

		const newScheduleId = await admin.as.mutation(api.schedule.drafts.publishScheduleDraft, {
			semester: "Spring 2026",
		});

		const { schedules, oldShifts } = await t.run(async (ctx) => ({
			schedules: await ctx.db.query("staffSchedules").collect(),
			oldShifts: await ctx.db
				.query("staffShifts")
				.withIndex("by_schedule_and_day", (q) => q.eq("scheduleId", oldScheduleId))
				.collect(),
		}));

		expect(schedules.find((s) => s._id === newScheduleId)?.status).toBe("PUBLISHED");
		expect(schedules.find((s) => s._id === oldScheduleId)?.status).toBe("SUPERSEDED");
		expect(schedules).toHaveLength(2);
		expect(oldShifts).toHaveLength(1);
	});

	test("a semester keeps one published schedule however many times it is republished", async () => {
		const { t, admin, student } = await setup();

		const publishAt = (startTime: string) =>
			publishSchedule(admin, {
				shifts: [{ userId: student.userId, dayOfWeek: 1, startTime, endTime: "12:00" }],
			});

		await publishAt("09:00");
		await publishAt("10:00");
		await publishAt("11:00");

		const statuses = await t.run(async (ctx) =>
			(await ctx.db.query("staffSchedules").collect()).map((s) => s.status),
		);

		expect(statuses.filter((status) => status === "PUBLISHED")).toHaveLength(1);
		expect(statuses.filter((status) => status === "SUPERSEDED")).toHaveLength(2);
	});

	test("publishing one semester leaves the other semester's schedules alone", async () => {
		const { t, admin, student } = await setup();
		await createSemester(t, {
			semester: "Fall 2026",
			startDate: "2026-09-02",
			endDate: "2026-12-10",
		});
		await publishSchedule(admin, {
			semester: "Fall 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 1, startTime: "09:00", endTime: "10:00" }],
		});

		await publishSchedule(admin, {
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});

		const fall = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester: "Fall 2026",
		});

		expect(fall?.shifts).toHaveLength(1);
	});

	test("there must be a draft to publish", async () => {
		const { admin } = await setup();

		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.drafts.publishScheduleDraft, {
					semester: "Spring 2026",
				}),
			),
		).toContain("There is no draft to publish for this semester");
	});

	test("publishing checks the draft's shifts again against today's class schedules", async () => {
		const { t, admin, student } = await setup();
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 2, startTime: "09:00", endTime: "10:00" }],
		});
		await t.run(async (ctx) => {
			const user = await ctx.db.get("users", student.userId);

			if (!user?.schedule?.current) throw new Error("expected a class schedule");

			await ctx.db.patch("users", student.userId, {
				schedule: {
					current: {
						...user.schedule.current,
						classes: [{ days: "We", startTime: "9:30 am", endTime: "10:30 am", dates: "1/20 - 5/6" }],
					},
				},
			});
		});

		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.drafts.publishScheduleDraft, {
					semester: "Spring 2026",
				}),
			),
		).toContain("Shift conflicts with class time for Sam Student on Wednesday 09:00-10:00");
		expect(
			await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
				semester: "Spring 2026",
			}),
		).toBeNull();
	});

	test("students see the new schedule once it is published", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const { admin, student } = await setup();
		await publishSchedule(admin, { shifts: [{ userId: student.userId, ...mondayMorning }] });

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 4, startTime: "10:00", endTime: "12:00" }],
		});
		const beforePublish = await student.as.query(api.schedule.schedule.getStudentSchedule, {});
		await admin.as.mutation(api.schedule.drafts.publishScheduleDraft, {
			semester: "Spring 2026",
		});
		const afterPublish = await student.as.query(api.schedule.schedule.getStudentSchedule, {});

		expect(beforePublish.schedule?.shifts.map((s) => s.dayOfWeek)).toEqual([0]);
		expect(afterPublish.schedule?.shifts.map((s) => s.dayOfWeek)).toEqual([4]);
	});

	test("students cannot publish a draft", async () => {
		const { admin, student } = await setup();
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [],
		});

		expect(
			await rejectionOf(
				student.as.mutation(api.schedule.drafts.publishScheduleDraft, {
					semester: "Spring 2026",
				}),
			),
		).toContain("Admin access required");
	});
});

describe("discarding a draft", () => {
	test("removes the draft and its shifts and leaves the published schedule alone", async () => {
		const { t, admin, student } = await setup();
		await publishStaffSchedule(t, admin.userId, {
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 4, startTime: "10:00", endTime: "12:00" }],
		});

		await admin.as.mutation(api.schedule.drafts.discardScheduleDraft, {
			semester: "Spring 2026",
		});

		const published = await admin.as.query(
			api.schedule.schedule.getScheduleForSemester,
			{ semester: "Spring 2026" },
		);

		const stored = await t.run(async (ctx) => ({
			schedules: await ctx.db.query("staffSchedules").collect(),
			shifts: await ctx.db.query("staffShifts").collect(),
		}));

		expect(
			await admin.as.query(api.schedule.drafts.getScheduleDraft, { semester: "Spring 2026" }),
		).toBeNull();
		expect(published?.shifts.map((s) => s.dayOfWeek)).toEqual([0]);
		expect(stored.schedules).toHaveLength(1);
		expect(stored.shifts).toHaveLength(1);
	});

	test("discarding when there is no draft changes nothing", async () => {
		const { admin } = await setup();

		await admin.as.mutation(api.schedule.drafts.discardScheduleDraft, {
			semester: "Spring 2026",
		});
	});

	test("a new draft after a discard starts from a clean snapshot", async () => {
		const { admin, student } = await setup();
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, ...mondayMorning }],
		});
		await admin.as.mutation(api.schedule.drafts.discardScheduleDraft, {
			semester: "Spring 2026",
		});

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [],
		});

		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, {
			semester: "Spring 2026",
		});

		expect(draft?.shifts).toEqual([]);
	});

	test("students cannot discard a draft", async () => {
		const { admin, student } = await setup();
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [],
		});

		expect(
			await rejectionOf(
				student.as.mutation(api.schedule.drafts.discardScheduleDraft, {
					semester: "Spring 2026",
				}),
			),
		).toContain("Admin access required");
	});
});
