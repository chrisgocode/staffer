import { describe, expect, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { type Backend, newBackend, signIn } from "./support/convex";
import { textPdf } from "./support/pdf";

const classes = [{ days: "MoWe", startTime: "10:10 am", endTime: "11:00 am", dates: "01/20/2026 - 05/01/2026" }];

function file(t: Backend, blob = new Blob(["%PDF"], { type: "application/pdf" })) {
	return t.run((ctx) => ctx.storage.store(blob));
}

/** A user as the previous release stored them, with the six legacy fields. */
function legacyUser(
	t: Backend,
	name: string,
	fields: Partial<{
		scheduleFileId: Id<"_storage">;
		scheduleFilename: string;
		classSchedule: typeof classes;
		pendingScheduleFileId: Id<"_storage">;
		pendingScheduleFilename: string;
		scheduleUploadError: string;
	}>,
) {
	return t.run((ctx) =>
		ctx.db.insert("users", { name, email: `${name}@bu.edu`, ...fields }),
	);
}

function fetchUser(t: Backend, id: Id<"users">) {
	return t.run((ctx) => ctx.db.get("users", id));
}

describe("schedule state migration", () => {
	test("each legacy state becomes the matching schedule", async () => {
		const t = newBackend();
		const [a, b, c, d, e] = await Promise.all([file(t), file(t), file(t), file(t), file(t)]);

		const ready = await legacyUser(t, "ready", {
			scheduleFileId: a,
			scheduleFilename: "fall.pdf",
			classSchedule: classes,
		});

		const replacing = await legacyUser(t, "replacing", {
			scheduleFileId: b,
			classSchedule: classes,
			pendingScheduleFileId: c,
			pendingScheduleFilename: "spring.pdf",
		});

		const rejected = await legacyUser(t, "rejected", {
			scheduleFileId: d,
			scheduleFilename: "fall.pdf",
			classSchedule: classes,
			scheduleUploadError: "No classes were found in x.pdf. Your previous schedule was kept.",
		});

		const parsing = await legacyUser(t, "parsing", {
			pendingScheduleFileId: e,
			pendingScheduleFilename: "first.pdf",
		});

		const none = await legacyUser(t, "none", {});

		const result = await t.action(internal.schedule.migrate.migrateScheduleState, {});

		expect(result).toEqual({ dryRun: false, scanned: 5, migrated: 4, needsManualFix: [] });
		expect((await fetchUser(t, ready))?.schedule).toEqual({
			current: { fileId: a, filename: "fall.pdf", classes },
			upload: undefined,
		});
		expect((await fetchUser(t, replacing))?.schedule).toEqual({
			current: { fileId: b, filename: undefined, classes },
			upload: { kind: "parsing", fileId: c, filename: "spring.pdf" },
		});
		expect((await fetchUser(t, rejected))?.schedule?.upload).toEqual({
			kind: "rejected",
			message: "No classes were found in x.pdf. Your previous schedule was kept.",
		});
		expect((await fetchUser(t, parsing))?.schedule).toEqual({
			current: undefined,
			upload: { kind: "parsing", fileId: e, filename: "first.pdf" },
		});
		expect((await fetchUser(t, none))?.schedule).toBeUndefined();
	});

	test("the legacy fields are gone afterwards", async () => {
		const t = newBackend();

		const id = await legacyUser(t, "ready", {
			scheduleFileId: await file(t),
			scheduleFilename: "fall.pdf",
			classSchedule: classes,
			pendingScheduleFileId: await file(t),
			pendingScheduleFilename: "spring.pdf",
			scheduleUploadError: "stale",
		});

		await t.action(internal.schedule.migrate.migrateScheduleState, {});

		expect(Object.keys((await fetchUser(t, id)) ?? {}).toSorted()).toEqual([
			"_creationTime",
			"_id",
			"email",
			"name",
			"schedule",
		]);
	});

	test("running it again changes nothing", async () => {
		const t = newBackend();

		const id = await legacyUser(t, "ready", {
			scheduleFileId: await file(t),
			classSchedule: classes,
		});

		await t.action(internal.schedule.migrate.migrateScheduleState, {});

		const migrated = await fetchUser(t, id);
		const again = await t.action(internal.schedule.migrate.migrateScheduleState, {});

		expect(again).toEqual({ dryRun: false, scanned: 1, migrated: 0, needsManualFix: [] });
		expect(await fetchUser(t, id)).toEqual(migrated);
	});

	test("a dry run reports the changes and writes nothing", async () => {
		const t = newBackend();

		const id = await legacyUser(t, "ready", {
			scheduleFileId: await file(t),
			classSchedule: classes,
		});

		const before = await fetchUser(t, id);

		const result = await t.action(internal.schedule.migrate.migrateScheduleState, {
			dryRun: true,
		});

		expect(result).toEqual({ dryRun: true, scanned: 1, migrated: 1, needsManualFix: [] });
		expect(await fetchUser(t, id)).toEqual(before);
	});

	test("every page of users is migrated", async () => {
		const t = newBackend();

		const ids = await Promise.all(
			["a", "b", "c", "d", "e"].map(async (name) =>
				legacyUser(t, name, { scheduleFileId: await file(t), classSchedule: classes }),
			),
		);

		const result = await t.action(internal.schedule.migrate.migrateScheduleState, {
			batchSize: 2,
		});

		expect(result.migrated).toBe(5);

		const users = await Promise.all(ids.map((id) => fetchUser(t, id)));
		expect(users.map((user) => user?.schedule?.current?.classes.length)).toEqual([1, 1, 1, 1, 1]);
	});

	test("a file without classes migrates with no classes", async () => {
		const t = newBackend();
		const fileId = await file(t);
		const id = await legacyUser(t, "no-classes", { scheduleFileId: fileId });

		const result = await t.action(internal.schedule.migrate.migrateScheduleState, {});

		expect(result).toEqual({ dryRun: false, scanned: 1, migrated: 1, needsManualFix: [] });
		expect((await fetchUser(t, id))?.schedule?.current).toEqual({
			fileId,
			filename: undefined,
			classes: [],
		});
	});

	test("classes without a file, or legacy fields beside a schedule, are reported and left untouched", async () => {
		const t = newBackend();
		const classesWithoutFile = await legacyUser(t, "no-file", { classSchedule: classes });
		const fileId = await file(t);
		const both = await legacyUser(t, "both", { scheduleFileId: fileId, classSchedule: classes });

		await t.run((ctx) =>
			ctx.db.patch("users", both, { schedule: { current: { fileId, classes } } }),
		);

		const before = await Promise.all([fetchUser(t, classesWithoutFile), fetchUser(t, both)]);

		const result = await t.action(internal.schedule.migrate.migrateScheduleState, {});

		expect(result.migrated).toBe(0);
		expect(new Set(result.needsManualFix)).toEqual(new Set([classesWithoutFile, both]));
		expect(await Promise.all([fetchUser(t, classesWithoutFile), fetchUser(t, both)])).toEqual(before);
	});

	test("an upload that was being read still completes after migrating", async () => {
		const t = newBackend();

		const pdf = await file(
			t,
			new Blob(
				[
					textPdf([
						"Days: TuTh",
						"Start: 10:10 am",
						"End: 11:00 am",
						"Dates: 01/20/2026 - 05/01/2026",
					]),
				],
				{ type: "application/pdf" },
			),
		);

		const id = await legacyUser(t, "parsing", {
			pendingScheduleFileId: pdf,
			pendingScheduleFilename: "spring.pdf",
		});

		await t.action(internal.schedule.migrate.migrateScheduleState, {});
		expect((await fetchUser(t, id))?.schedule?.upload?.kind).toBe("parsing");

		await t.action(internal.schedule.parse.parseSchedulePDF, { userId: id, storageId: pdf });

		expect((await fetchUser(t, id))?.schedule).toEqual({
			current: {
				fileId: pdf,
				filename: "spring.pdf",
				classes: [{ days: "TuTh", startTime: "10:10 am", endTime: "11:00 am", dates: "01/20/2026 - 05/01/2026" }],
			},
		});
	});

	test("a migrated user can be seen and deleted through the app", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const fileId = await file(t);

		await t.run((ctx) =>
			ctx.db.patch("users", student.userId, {
				scheduleFileId: fileId,
				scheduleFilename: "fall.pdf",
				classSchedule: classes,
			}),
		);

		await t.action(internal.schedule.migrate.migrateScheduleState, {});

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.filename).toBe("fall.pdf");
		expect(await student.as.query(api.users.getScheduleUrl, {})).toBeString();

		await student.as.mutation(api.users.deleteSchedule, {});
		expect((await student.as.query(api.users.getCurrentUser, {}))?.schedule).toBeUndefined();
	});

	test("before migration the current user query hides the legacy fields", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		await t.run((ctx) =>
			ctx.db.patch("users", student.userId, {
				scheduleFileId: undefined,
				scheduleUploadError: "left over",
			}),
		);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user).not.toHaveProperty("scheduleUploadError");
	});
});
