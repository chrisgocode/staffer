import { describe, expect, setSystemTime, test, afterEach } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setNewYorkTime } from "./support/clock";
import {
	createSemester,
	newBackend,
	publishSchedule,
	signIn,
	studentWithClasses,
	type Backend,
} from "./support/convex";

afterEach(() => {
	setSystemTime();
});

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	const student = await studentWithClasses(t, "Sam Student");
	await createSemester(t);

	return { t, admin, student };
}

async function insertLegacySchedule(
	t: Backend,
	{
		createdBy,
		userId,
		isActive,
		dayOfWeek,
		semester = "Spring 2026",
		createdAt = 0,
	}: {
		createdBy: Id<"users">;
		userId: Id<"users">;
		isActive: boolean;
		dayOfWeek: number;
		semester?: string;
		createdAt?: number;
	},
) {
	return await t.run(async (ctx) => {
		const scheduleId = await ctx.db.insert("staffSchedules", {
			semester,
			createdAt,
			createdBy,
			isActive,
		});

		await ctx.db.insert("staffShifts", {
			scheduleId,
			userId,
			dayOfWeek,
			startTime: "09:00",
			endTime: "10:00",
		});

		return scheduleId;
	});
}

async function setupLegacy() {
	const { t, admin, student } = await setup();
	const shared = { createdBy: admin.userId, userId: student.userId };
	const superseded = await insertLegacySchedule(t, { ...shared, isActive: false, dayOfWeek: 1 });
	const published = await insertLegacySchedule(t, { ...shared, isActive: true, dayOfWeek: 3 });

	return { t, superseded, published };
}

describe("schedules published before drafts existed", () => {
	test("students and admins still see the schedule that was active", async () => {
		setNewYorkTime("2026-03-02 10:00 New York");
		const { t, admin, student } = await setup();
		await insertLegacySchedule(t, { createdBy: admin.userId, userId: student.userId, isActive: false, dayOfWeek: 1 });
		await insertLegacySchedule(t, { createdBy: admin.userId, userId: student.userId, isActive: true, dayOfWeek: 3 });

		const adminView = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester: "Spring 2026",
		});

		const studentView = await student.as.query(api.schedule.schedule.getStudentSchedule, {});

		expect(adminView?.shifts.map((s) => s.dayOfWeek)).toEqual([3]);
		expect(studentView.schedule?.shifts.map((s) => s.dayOfWeek)).toEqual([3]);
	});

	test("publishing a draft supersedes the schedule that was active", async () => {
		const { t, admin, student } = await setup();
		await insertLegacySchedule(t, { createdBy: admin.userId, userId: student.userId, isActive: true, dayOfWeek: 3 });

		await publishSchedule(admin, {
			shifts: [{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "10:00" }],
		});

		const published = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester: "Spring 2026",
		});

		const schedules = await t.run((ctx) => ctx.db.query("staffSchedules").collect());

		expect(published?.shifts.map((s) => s.dayOfWeek)).toEqual([0]);
		expect(schedules.map((s) => s.status)).toContain("PUBLISHED");
		expect(schedules.map((s) => s.status)).toContain("SUPERSEDED");
		expect(schedules.map((s) => s.isActive)).toEqual([undefined, undefined]);
	});
});

describe("migrating schedules to the draft lifecycle", () => {
	test("an active schedule becomes PUBLISHED and an inactive one SUPERSEDED, with every shift kept", async () => {
		const { t, superseded, published } = await setupLegacy();

		const result = await t.action(internal.schedule.migrate.migrateScheduleStatus, {});

		const stored = await t.run(async (ctx) => ({
			superseded: await ctx.db.get("staffSchedules", superseded),
			published: await ctx.db.get("staffSchedules", published),
			shifts: await ctx.db.query("staffShifts").collect(),
		}));

		expect(result).toEqual({ dryRun: false, scanned: 2, migrated: 2, needsManualFix: [] });
		expect(stored.superseded?.status).toBe("SUPERSEDED");
		expect(stored.superseded?.isActive).toBeUndefined();
		expect(stored.published?.status).toBe("PUBLISHED");
		expect(stored.published?.isActive).toBeUndefined();
		expect(stored.shifts).toHaveLength(2);
	});

	test("a dry run reports what would change and writes nothing", async () => {
		const { t, published } = await setupLegacy();

		const result = await t.action(internal.schedule.migrate.migrateScheduleStatus, { dryRun: true });

		const stored = await t.run((ctx) => ctx.db.get("staffSchedules", published));

		expect(result).toEqual({ dryRun: true, scanned: 2, migrated: 2, needsManualFix: [] });
		expect(stored?.status).toBeUndefined();
		expect(stored?.isActive).toBe(true);
	});

	test("running it again reports nothing left to migrate", async () => {
		const { t } = await setupLegacy();
		await t.action(internal.schedule.migrate.migrateScheduleStatus, {});

		const second = await t.action(internal.schedule.migrate.migrateScheduleStatus, {});

		expect(second).toEqual({ dryRun: false, scanned: 2, migrated: 0, needsManualFix: [] });
	});

	test("it works through more schedules than fit in one batch", async () => {
		const { t, admin, student } = await setup();

		await Promise.all(
			[0, 1, 2, 3, 4].map((dayOfWeek) =>
				insertLegacySchedule(t, {
					createdBy: admin.userId,
					userId: student.userId,
					isActive: false,
					dayOfWeek,
				}),
			),
		);

		const result = await t.action(internal.schedule.migrate.migrateScheduleStatus, { batchSize: 2 });

		expect(result.migrated).toBe(5);
	});

	test("schedules already on the new lifecycle are left alone", async () => {
		const { t, admin, student } = await setup();
		await publishSchedule(admin, {
			shifts: [{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "10:00" }],
		});
		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [],
		});

		const result = await t.action(internal.schedule.migrate.migrateScheduleStatus, {});

		expect(result).toEqual({ dryRun: false, scanned: 2, migrated: 0, needsManualFix: [] });
	});

	test("a schedule with neither a status nor an active flag is reported and not touched", async () => {
		const { t, admin } = await setup();

		const orphan = await t.run((ctx) =>
			ctx.db.insert("staffSchedules", {
				semester: "Spring 2026",
				createdAt: 0,
				createdBy: admin.userId,
			}),
		);

		const result = await t.action(internal.schedule.migrate.migrateScheduleStatus, {});

		const stored = await t.run((ctx) => ctx.db.get("staffSchedules", orphan));

		expect(result.needsManualFix).toEqual([orphan]);
		expect(stored?.status).toBeUndefined();
	});
});
