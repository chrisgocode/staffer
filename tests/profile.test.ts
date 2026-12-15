import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { type Backend, newBackend, rejectionOf, signIn } from "./support/convex";
import { textPdf } from "./support/pdf";

function upload(t: Backend, blob = new Blob(["avatar"], { type: "image/png" })) {
	return t.run((ctx) => ctx.storage.store(blob));
}

function stored(t: Backend, id: Id<"_storage">) {
	return t.run(async (ctx) => (await ctx.storage.getUrl(id)) !== null);
}

describe("profile avatar", () => {
	test("replacing or removing an avatar deletes the old file", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const first = await upload(t);
		const second = await upload(t);

		await student.as.mutation(api.users.updateUserAvatar, { storageId: first });
		await student.as.mutation(api.users.updateUserAvatar, { storageId: second });
		expect(await stored(t, first)).toBe(false);
		expect(await stored(t, second)).toBe(true);
		expect((await student.as.query(api.users.getCurrentUser, {}))?.imageUrl).toBeString();

		await student.as.mutation(api.users.deleteUserAvatar, {});
		expect(await stored(t, second)).toBe(false);
		expect((await student.as.query(api.users.getCurrentUser, {}))?.imageUrl).toBeUndefined();
	});

	test("re-saving the same avatar keeps the file", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const file = await upload(t);

		await student.as.mutation(api.users.updateUserAvatar, { storageId: file });
		await student.as.mutation(api.users.updateUserAvatar, { storageId: file });

		expect(await stored(t, file)).toBe(true);
	});
});

describe("file ownership", () => {
	test("a user cannot take over, view, or delete another user's files", async () => {
		const t = newBackend();
		const victim = await signIn(t, { name: "Vic Victim", role: "STUDENT" });
		const attacker = await signIn(t, { name: "Ann Attacker", role: "STUDENT" });
		const avatar = await upload(t);
		await victim.as.mutation(api.users.updateUserAvatar, { storageId: avatar });

		const schedule = await t.run((ctx) =>
			ctx.storage.store(new Blob(["%PDF"], { type: "application/pdf" })),
		);

		await t.run((ctx) =>
			ctx.db.patch("users", victim.userId, {
				schedule: { current: { fileId: schedule, classes: [] } },
			}),
		);

		const errors = await Promise.all(
			[avatar, schedule].flatMap((storageId) => [
				rejectionOf(attacker.as.mutation(api.users.updateUserAvatar, { storageId })),
				rejectionOf(attacker.as.mutation(api.users.uploadSchedule, { storageId })),
			]),
		);

		expect(new Set(errors)).toEqual(new Set(["This file belongs to another user"]));
		await attacker.as.mutation(api.users.deleteUserAvatar, {});
		await attacker.as.mutation(api.users.deleteSchedule, {});

		expect(await stored(t, avatar)).toBe(true);
		expect(await stored(t, schedule)).toBe(true);
		expect(await attacker.as.action(api.users.scheduleFile, {})).toBeNull();
	});
});

describe("class schedule file", () => {
	test("only the signed-in owner with active access can open their schedule PDF", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		const revoked = await signIn(t, { name: "Rex Revoked", role: "STUDENT", status: "REVOKED" });

		const pdf = await upload(t, new Blob(["%PDF-1.7 fall"], { type: "application/pdf" }));

		await t.run(async (ctx) => {
			await ctx.db.patch("users", student.userId, {
				schedule: { current: { fileId: pdf, filename: "fall.pdf", classes: [] } },
			});
			await ctx.db.patch("users", revoked.userId, {
				schedule: { current: { fileId: pdf, classes: [] } },
			});
		});

		const file = await student.as.action(api.users.scheduleFile, {});

		expect(file?.filename).toBe("fall.pdf");
		expect(new TextDecoder().decode(file?.bytes)).toBe("%PDF-1.7 fall");
		expect(await other.as.action(api.users.scheduleFile, {})).toBeNull();
		expect(await revoked.as.action(api.users.scheduleFile, {})).toBeNull();
		expect(await t.action(api.users.scheduleFile, {})).toBeNull();
	});
});

describe("upload checks", () => {
	test("avatars must be raster images of at most 5 MB", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const svg = await upload(t, new Blob(["<svg/>"], { type: "image/svg+xml" }));
		const html = await upload(t, new Blob(["<b>"], { type: "text/html" }));

		const huge = await upload(
			t,
			new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" }),
		);

		const errors = await Promise.all(
			[svg, html].map((storageId) =>
				rejectionOf(student.as.mutation(api.users.updateUserAvatar, { storageId })),
			),
		);

		expect(new Set(errors)).toEqual(
			new Set(["Avatars must be PNG, JPEG, GIF, or WebP images"]),
		);
		expect(
			await rejectionOf(
				student.as.mutation(api.users.updateUserAvatar, { storageId: huge }),
			),
		).toContain("Avatars must be 5 MB or smaller");
		expect(
			(await student.as.query(api.users.getCurrentUser, {}))?.imageUrl,
		).toBeUndefined();
	});

	test("schedules must be PDFs of at most 1 MB", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const png = await upload(t);

		const huge = await upload(
			t,
			new Blob([new Uint8Array(1024 * 1024 + 1)], { type: "application/pdf" }),
		);

		expect(
			await rejectionOf(
				student.as.mutation(api.users.uploadSchedule, { storageId: png }),
			),
		).toContain("Schedules must be PDF files");
		expect(
			await rejectionOf(
				student.as.mutation(api.users.uploadSchedule, { storageId: huge }),
			),
		).toContain("Schedules must be 1 MB or smaller");
		expect(await student.as.action(api.users.scheduleFile, {})).toBeNull();
	});
});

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

function settle(t: Backend) {
	return t.finishAllScheduledFunctions(() => {});
}

describe("class schedule upload", () => {
	test("a parsed PDF replaces the previous schedule and its file", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const first = await upload(t, classPdf("MoWe"));
		const second = await upload(t, classPdf("TuTh"));

		await student.as.mutation(api.users.uploadSchedule, {
			storageId: first,
			filename: "fall.pdf",
		});
		await settle(t);
		await student.as.mutation(api.users.uploadSchedule, {
			storageId: second,
			filename: "spring.pdf",
		});
		await settle(t);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.filename).toBe("spring.pdf");
		expect(user?.schedule?.current?.classes.map((c) => c.days)).toEqual(["TuTh"]);
		expect(user?.schedule?.upload).toBeUndefined();
		expect(await stored(t, first)).toBe(false);
	});

	test("a PDF with no classes keeps the previous schedule and reports why", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const good = await upload(t, classPdf("MoWe"));

		const unreadable = await upload(
			t,
			new Blob([textPdf(["Unofficial transcript"])], { type: "application/pdf" }),
		);

		await student.as.mutation(api.users.uploadSchedule, {
			storageId: good,
			filename: "fall.pdf",
		});
		await settle(t);
		await student.as.mutation(api.users.uploadSchedule, {
			storageId: unreadable,
			filename: "transcript.pdf",
		});
		await settle(t);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.filename).toBe("fall.pdf");
		expect(user?.schedule?.current?.classes.map((c) => c.days)).toEqual(["MoWe"]);
		expect(user?.schedule?.upload?.kind).toBe("rejected");
		expect(JSON.stringify(user?.schedule?.upload)).toContain("transcript.pdf");
		expect(await stored(t, good)).toBe(true);
		expect(await stored(t, unreadable)).toBe(false);
	});

	test("only the latest of two quick uploads is applied", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const older = await upload(t, classPdf("MoWe"));
		const newer = await upload(t, classPdf("TuTh"));

		await student.as.mutation(api.users.uploadSchedule, {
			storageId: older,
			filename: "older.pdf",
		});
		await student.as.mutation(api.users.uploadSchedule, {
			storageId: newer,
			filename: "newer.pdf",
		});
		await settle(t);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.filename).toBe("newer.pdf");
		expect(user?.schedule?.current?.classes.map((c) => c.days)).toEqual(["TuTh"]);
		expect(await stored(t, older)).toBe(false);
	});
});

describe("class schedule upload state", () => {
	test("the current schedule stays in force while a new upload is read", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const first = await upload(t, classPdf("MoWe"));
		const second = await upload(t, classPdf("TuTh"));

		await student.as.mutation(api.users.uploadSchedule, {
			storageId: first,
			filename: "fall.pdf",
		});
		await settle(t);
		await student.as.mutation(api.users.uploadSchedule, {
			storageId: second,
			filename: "spring.pdf",
		});

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.current?.filename).toBe("fall.pdf");
		expect(user?.schedule?.upload).toEqual({
			kind: "parsing",
			fileId: second,
			filename: "spring.pdf",
		});
	});

	test("deleting while an upload is being read leaves no schedule behind", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const file = await upload(t, classPdf("MoWe"));

		await student.as.mutation(api.users.uploadSchedule, {
			storageId: file,
			filename: "fall.pdf",
		});
		await student.as.mutation(api.users.deleteSchedule, {});
		await settle(t);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule).toBeUndefined();
		expect(await stored(t, file)).toBe(false);
	});

	test("deleting removes the current schedule and its file", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const file = await upload(t, classPdf("MoWe"));

		await student.as.mutation(api.users.uploadSchedule, { storageId: file });
		await settle(t);
		await student.as.mutation(api.users.deleteSchedule, {});

		expect((await student.as.query(api.users.getCurrentUser, {}))?.schedule).toBeUndefined();
		expect(await student.as.action(api.users.scheduleFile, {})).toBeNull();
		expect(await stored(t, file)).toBe(false);
	});

	test("a rejected upload message is cleared by the next upload", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		const unreadable = await upload(
			t,
			new Blob([textPdf(["Unofficial transcript"])], { type: "application/pdf" }),
		);

		const good = await upload(t, classPdf("MoWe"));

		await student.as.mutation(api.users.uploadSchedule, { storageId: unreadable });
		await settle(t);
		expect(
			(await student.as.query(api.users.getCurrentUser, {}))?.schedule?.upload?.kind,
		).toBe("rejected");

		await student.as.mutation(api.users.uploadSchedule, { storageId: good });
		await settle(t);

		const user = await student.as.query(api.users.getCurrentUser, {});
		expect(user?.schedule?.upload).toBeUndefined();
		expect(user?.schedule?.current?.fileId).toBe(good);
	});
});

describe("display name", () => {
	test("names are trimmed and must be 1 to 80 characters", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		const errors = await Promise.all(
			["   ", "x".repeat(81)].map((name) =>
				rejectionOf(student.as.mutation(api.users.updateUserName, { name })),
			),
		);

		expect(errors).toEqual([
			"Name must be 1 to 80 characters",
			"Name must be 1 to 80 characters",
		]);

		await student.as.mutation(api.users.updateUserName, { name: "  Sam  " });
		expect((await student.as.query(api.users.getCurrentUser, {}))?.name).toBe("Sam");
	});
});
