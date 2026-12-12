import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import {
	createSemester,
	newBackend,
	publishStaffSchedule,
	rejectionOf,
	signIn,
	studentWithClasses,
} from "./support/convex";

const FALL = "Fall 2026";
const SPRING = "Spring 2026";

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

	const sam = await studentWithClasses(t, "Sam Student", [
		{ days: "MoWe", startTime: "12:30 pm", endTime: "1:45 pm", dates: "9/2 - 12/17" },
	]);

	const olive = await signIn(t, { name: "Olive Other", role: "STUDENT" });
	const rae = await signIn(t, { name: "Rae Revoked", role: "STUDENT", status: "REVOKED" });

	await createSemester(t, { semester: SPRING, startDate: "2026-01-20", endDate: "2026-05-06" });
	await createSemester(t, { semester: FALL, startDate: "2026-09-02", endDate: "2026-12-17" });

	await publishStaffSchedule(t, admin.userId, {
		semester: SPRING,
		shifts: [
			{ userId: sam.userId, dayOfWeek: 0, startTime: "12:00", endTime: "14:00" },
			{ userId: sam.userId, dayOfWeek: 1, startTime: "12:00", endTime: "14:00" },
			{ userId: olive.userId, dayOfWeek: 2, startTime: "09:00", endTime: "11:00" },
			{ userId: rae.userId, dayOfWeek: 4, startTime: "15:00", endTime: "17:00" },
		],
	});

	return { t, admin, sam, olive };
}

describe("copying a staff schedule from another semester", () => {
	test("the preview keeps shifts that still fit and skips the rest with a reason", async () => {
		const { admin } = await setup();

		const preview = await admin.as.query(api.schedule.copy.previewCopyFromSemester, {
			fromSemester: SPRING,
			toSemester: FALL,
		});

		expect(
			preview?.kept.map((shift) => [shift.userName, shift.dayOfWeek, shift.startTime]),
		).toEqual([
			["Sam Student", 1, "12:00"],
			["Olive Other", 2, "09:00"],
		]);
		expect(
			preview?.skipped.map((shift) => [shift.userName, shift.dayOfWeek, shift.reason]),
		).toEqual([
			["Sam Student", 0, "Has class then"],
			["Rae Revoked", 4, "No longer an active student"],
		]);
	});

	test("copying writes the kept shifts into the target semester's draft", async () => {
		const { admin } = await setup();

		const result = await admin.as.mutation(api.schedule.copy.copyFromSemester, {
			fromSemester: SPRING,
			toSemester: FALL,
		});

		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, {
			semester: FALL,
		});

		expect(result).toEqual({ copied: 2, skipped: 2 });
		expect(
			draft?.shifts
				.map((shift) => [shift.userName, shift.dayOfWeek, shift.startTime, shift.endTime])
				.toSorted(),
		).toEqual([
			["Olive Other", 2, "09:00", "11:00"],
			["Sam Student", 1, "12:00", "14:00"],
		]);
	});

	test("copying replaces what was already in the target's draft", async () => {
		const { admin, olive } = await setup();

		await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: FALL,
			shifts: [{ userId: olive.userId, dayOfWeek: 3, startTime: "10:00", endTime: "12:00" }],
		});

		await admin.as.mutation(api.schedule.copy.copyFromSemester, {
			fromSemester: SPRING,
			toSemester: FALL,
		});

		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, {
			semester: FALL,
		});

		expect(draft?.shifts.map((shift) => shift.dayOfWeek).toSorted()).toEqual([1, 2]);
	});

	test("a semester with no published schedule has nothing to copy", async () => {
		const { admin } = await setup();

		expect(
			await admin.as.query(api.schedule.copy.previewCopyFromSemester, {
				fromSemester: "Fall 2025",
				toSemester: FALL,
			}),
		).toBeNull();
		expect(
			await rejectionOf(
				admin.as.mutation(api.schedule.copy.copyFromSemester, {
					fromSemester: "Fall 2025",
					toSemester: FALL,
				}),
			),
		).toContain("Fall 2025 has no published schedule to copy");
	});

	test("only admins can preview or copy", async () => {
		const { t, olive } = await setup();

		expect(
			await rejectionOf(
				olive.as.query(api.schedule.copy.previewCopyFromSemester, {
					fromSemester: SPRING,
					toSemester: FALL,
				}),
			),
		).toBeTruthy();
		expect(
			await rejectionOf(
				t.mutation(api.schedule.copy.copyFromSemester, {
					fromSemester: SPRING,
					toSemester: FALL,
				}),
			),
		).toBeTruthy();
	});
});
