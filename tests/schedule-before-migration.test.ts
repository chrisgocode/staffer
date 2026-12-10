import { describe, expect, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { type Backend, newBackend, rejectionOf, signIn } from "./support/convex";
import { textPdf } from "./support/pdf";

// Users the schedule migration has not reached still hold their schedule in the
// six legacy fields. The app must treat them exactly like migrated users.

const classes = [
	{ days: "MoWe", startTime: "12:30 pm", endTime: "1:45 pm", dates: "1/20 - 5/6" },
];

function file(t: Backend, blob = new Blob(["%PDF"], { type: "application/pdf" })) {
	return t.run((ctx) => ctx.storage.store(blob));
}

function stored(t: Backend, id: Id<"_storage">) {
	return t.run(async (ctx) => (await ctx.storage.getUrl(id)) !== null);
}

function classPdf(days: string) {
	return new Blob(
		[
			textPdf([
				`Days: ${days}`,
				"Start: 10:10 am",
				"End: 11:00 am",
				"Dates: 01/20/2026 - 05/01/2026",
			]),
		],
		{ type: "application/pdf" },
	);
}

/** A signed-in student whose schedule is stored in the legacy fields. */
async function legacyStudent(t: Backend, withClasses = true) {
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
	const fileId = await file(t);

	await t.run((ctx) =>
		ctx.db.patch("users", student.userId, {
			scheduleFileId: fileId,
			scheduleFilename: "fall.pdf",
			classSchedule: withClasses ? classes : undefined,
		}),
	);

	return { student, fileId };
}

/** The legacy schedule fields still present on the user document. */
function legacyFieldsOf(t: Backend, id: Id<"users">) {
	const legacy = new Set([
		"scheduleFileId",
		"scheduleFilename",
		"classSchedule",
		"pendingScheduleFileId",
		"pendingScheduleFilename",
		"scheduleUploadError",
	]);

	return t.run(async (ctx) =>
		Object.keys((await ctx.db.get("users", id)) ?? {}).filter((key) => legacy.has(key)),
	);
}

describe("an unmigrated user", () => {
	test("sees their schedule, file and classes", async () => {
		const t = newBackend();
		const { student } = await legacyStudent(t);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.filename).toBe("fall.pdf");
		expect(user?.schedule?.current?.classes).toEqual(classes);
		expect(await student.as.query(api.users.getScheduleUrl, {})).toBeString();
	});

	test("sees a pending upload and a rejected one", async () => {
		const t = newBackend();
		const { student } = await legacyStudent(t);
		const pending = await file(t);

		await t.run((ctx) =>
			ctx.db.patch("users", student.userId, {
				pendingScheduleFileId: pending,
				pendingScheduleFilename: "spring.pdf",
			}),
		);

		expect((await student.as.query(api.users.getCurrentUser, {}))?.schedule?.upload).toEqual({
			kind: "parsing",
			fileId: pending,
			filename: "spring.pdf",
		});

		await t.run((ctx) =>
			ctx.db.patch("users", student.userId, {
				pendingScheduleFileId: undefined,
				pendingScheduleFilename: undefined,
				scheduleUploadError: "No classes were found in x.pdf.",
			}),
		);

		expect((await student.as.query(api.users.getCurrentUser, {}))?.schedule?.upload).toEqual({
			kind: "rejected",
			message: "No classes were found in x.pdf.",
		});
	});

	test("keeps a file without classes: viewable, and blocks nothing", async () => {
		const t = newBackend();
		const { student } = await legacyStudent(t, false);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.classes).toEqual([]);
		expect(await student.as.query(api.users.getScheduleUrl, {})).toBeString();
	});

	test("stays deleted after deleting their schedule, and the legacy files are deleted", async () => {
		const t = newBackend();
		const { student, fileId } = await legacyStudent(t);
		const pending = await file(t);

		await t.run((ctx) =>
			ctx.db.patch("users", student.userId, {
				pendingScheduleFileId: pending,
				pendingScheduleFilename: "spring.pdf",
			}),
		);

		await student.as.mutation(api.users.deleteSchedule, {});

		expect(await stored(t, fileId)).toBe(false);
		expect(await stored(t, pending)).toBe(false);
		expect(await legacyFieldsOf(t, student.userId)).toEqual([]);

		const migration = await t.action(internal.schedule.migrate.migrateScheduleState, {});
		expect(migration.migrated).toBe(0);
		expect((await student.as.query(api.users.getCurrentUser, {}))?.schedule).toBeUndefined();
		expect(await student.as.query(api.users.getScheduleUrl, {})).toBeNull();
	});

	test("loses the legacy file when a new upload parses", async () => {
		const t = newBackend();
		const { student, fileId } = await legacyStudent(t);
		const next = await file(t, classPdf("TuTh"));

		await student.as.mutation(api.users.uploadSchedule, {
			storageId: next,
			filename: "spring.pdf",
		});

		// Uploading already moved them off the legacy fields, and kept the old schedule.
		expect(await legacyFieldsOf(t, student.userId)).toEqual([]);
		expect((await student.as.query(api.users.getCurrentUser, {}))?.schedule?.current?.fileId).toBe(
			fileId,
		);

		await t.finishAllScheduledFunctions(() => {});

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.fileId).toBe(next);
		expect(user?.schedule?.current?.classes.map((c) => c.days)).toEqual(["TuTh"]);
		expect(await stored(t, fileId)).toBe(false);
		expect(await stored(t, next)).toBe(true);

		const migration = await t.action(internal.schedule.migrate.migrateScheduleState, {});
		expect(migration.migrated).toBe(0);
	});

	test("keeps the legacy schedule and file when a new upload is rejected", async () => {
		const t = newBackend();
		const { student, fileId } = await legacyStudent(t);

		const unreadable = await file(
			t,
			new Blob([textPdf(["Unofficial transcript"])], { type: "application/pdf" }),
		);

		await student.as.mutation(api.users.uploadSchedule, { storageId: unreadable });
		await t.finishAllScheduledFunctions(() => {});

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.fileId).toBe(fileId);
		expect(user?.schedule?.upload?.kind).toBe("rejected");
		expect(await stored(t, fileId)).toBe(true);
		expect(await stored(t, unreadable)).toBe(false);
	});

	test("supersedes a legacy pending upload, deleting its file", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const pending = await file(t);
		const next = await file(t, classPdf("TuTh"));

		await t.run((ctx) =>
			ctx.db.patch("users", student.userId, {
				pendingScheduleFileId: pending,
				pendingScheduleFilename: "old.pdf",
			}),
		);

		await student.as.mutation(api.users.uploadSchedule, { storageId: next });

		expect(await stored(t, pending)).toBe(false);
		expect(await legacyFieldsOf(t, student.userId)).toEqual([]);
	});

	test("completes an upload that was pending before the migration, without migrating first", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const pdf = await file(t, classPdf("TuTh"));

		await t.run((ctx) =>
			ctx.db.patch("users", student.userId, {
				pendingScheduleFileId: pdf,
				pendingScheduleFilename: "spring.pdf",
			}),
		);

		await t.action(internal.schedule.parse.parseSchedulePDF, {
			userId: student.userId,
			storageId: pdf,
		});

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.fileId).toBe(pdf);
		expect(await legacyFieldsOf(t, student.userId)).toEqual([]);
	});
});

async function adminAndLegacyStudent(withClasses = true) {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	const { student } = await legacyStudent(t, withClasses);

	return { t, admin, student };
}

describe("admin views of an unmigrated user", () => {
	test("the staff list shows their classes", async () => {
		const { admin, student } = await adminAndLegacyStudent();

		const staff = await admin.as.query(api.schedule.schedule.getStaffMembers, {});
		expect(staff.find((member) => member._id === student.userId)?.classSchedule).toEqual(classes);
	});

	test("publishing shifts over their classes is rejected", async () => {
		const { admin, student } = await adminAndLegacyStudent();

		const publish = (dayOfWeek: number, startTime: string, endTime: string) =>
			admin.as.mutation(api.schedule.schedule.publishSchedule, {
				semester: "Spring 2026",
				shifts: [{ userId: student.userId, dayOfWeek, startTime, endTime }],
			});

		expect(await rejectionOf(publish(0, "13:00", "15:00"))).toContain(
			"Shift conflicts with class time for Sam Student on Monday",
		);
	});

	test("a file without classes blocks nothing", async () => {
		const { admin, student } = await adminAndLegacyStudent(false);

		await admin.as.mutation(api.schedule.schedule.publishSchedule, {
			semester: "Spring 2026",
			shifts: [{ userId: student.userId, dayOfWeek: 0, startTime: "13:00", endTime: "15:00" }],
		});
	});
});
