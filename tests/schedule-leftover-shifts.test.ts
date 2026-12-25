import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
	type Backend,
	createSemester,
	newBackend,
	publishSchedule,
	ruleViolationOf,
	signIn,
	studentWithClasses,
} from "./support/convex";

type SavedShift = { userId: Id<"users">; dayOfWeek: number; startTime: string; endTime: string };

const semester = "Spring 2026";

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const sam = await studentWithClasses(t, "Sam Park", []);
	const alex = await studentWithClasses(t, "Alex Kim", []);
	await createSemester(t);

	const save = (shifts: SavedShift[]) =>
		admin.as.mutation(api.schedule.drafts.saveScheduleDraft, { semester, shifts });

	const publish = () => admin.as.mutation(api.schedule.drafts.publishScheduleDraft, { semester });

	const savedShifts = async () => {
		const draft = await admin.as.query(api.schedule.drafts.getScheduleDraft, { semester });

		return draft?.shifts.map((shift) => [shift.userName, shift.dayOfWeek, shift.startTime]);
	};

	return {
		t,
		admin,
		sam,
		alex,
		save,
		publish,
		savedShifts,
		samMonday: { userId: sam.userId, dayOfWeek: 0, startTime: "09:00", endTime: "11:00" },
		alexTuesday: { userId: alex.userId, dayOfWeek: 1, startTime: "13:00", endTime: "15:00" },
	};
}

async function uploadClass(
	t: Backend,
	userId: Id<"users">,
	meeting: { days: string; startTime: string; endTime: string },
) {
	await t.run(async (ctx) => {
		const user = await ctx.db.get("users", userId);

		if (!user?.schedule?.current) throw new Error("expected a class schedule");

		await ctx.db.patch("users", userId, {
			schedule: {
				current: { ...user.schedule.current, classes: [{ ...meeting, dates: "1/20 - 5/6" }] },
			},
		});
	});
}

async function twoClashes() {
	const schedule = await setup();
	const { t, admin, sam, alex, samMonday, alexTuesday } = schedule;
	await publishSchedule(admin, { shifts: [samMonday, alexTuesday] });
	await uploadClass(t, sam.userId, { days: "Mo", startTime: "9:30 am", endTime: "10:30 am" });
	await uploadClass(t, alex.userId, { days: "TuTh", startTime: "1:30 pm", endTime: "2:30 pm" });

	return schedule;
}

describe("a shift left behind by someone who lost student access", () => {
	test("does not block other edits after their access is revoked", async () => {
		const { admin, sam, save, savedShifts, samMonday, alexTuesday } = await setup();
		await publishSchedule(admin, { shifts: [samMonday] });
		await admin.as.mutation(api.access.revokeAccess, { email: sam.email });

		await save([samMonday, alexTuesday]);
		await save([samMonday, { ...alexTuesday, dayOfWeek: 2 }]);

		expect(await savedShifts()).toEqual([
			["Sam Park", 0, "09:00"],
			["Alex Kim", 2, "13:00"],
		]);
	});

	test("does not block other edits after they become an admin", async () => {
		const { admin, sam, save, savedShifts, samMonday, alexTuesday } = await setup();
		await publishSchedule(admin, { shifts: [samMonday] });
		await admin.as.mutation(api.access.grantAccess, { email: sam.email, role: "ADMIN" });

		await save([samMonday, alexTuesday]);

		expect(await savedShifts()).toEqual([
			["Sam Park", 0, "09:00"],
			["Alex Kim", 1, "13:00"],
		]);
	});

	test("does not block other edits when only the draft holds it", async () => {
		const { admin, sam, save, savedShifts, samMonday, alexTuesday } = await setup();
		await save([samMonday]);
		await admin.as.mutation(api.access.revokeAccess, { email: sam.email });

		await save([samMonday, alexTuesday]);

		expect(await savedShifts()).toEqual([
			["Sam Park", 0, "09:00"],
			["Alex Kim", 1, "13:00"],
		]);
	});

	test("can be deleted, and the deletion undone until it is published", async () => {
		const { admin, sam, save, savedShifts, samMonday, alexTuesday } = await setup();
		await publishSchedule(admin, { shifts: [samMonday, alexTuesday] });
		await admin.as.mutation(api.access.revokeAccess, { email: sam.email });

		await save([alexTuesday]);
		expect(await savedShifts()).toEqual([["Alex Kim", 1, "13:00"]]);

		await save([alexTuesday, samMonday]);
		expect(await savedShifts()).toEqual([
			["Sam Park", 0, "09:00"],
			["Alex Kim", 1, "13:00"],
		]);
	});

	test("cannot be moved, resized, repeated or joined by another", async () => {
		const { admin, sam, save, savedShifts, samMonday } = await setup();
		await publishSchedule(admin, { shifts: [samMonday] });
		await save([samMonday]);
		await admin.as.mutation(api.access.revokeAccess, { email: sam.email });

		expect(await ruleViolationOf(save([{ ...samMonday, dayOfWeek: 3 }]))).toBe(
			"Shifts can only be assigned to active students. Check Sam Park's shift on Thursday 09:00-11:00",
		);
		expect(await ruleViolationOf(save([{ ...samMonday, endTime: "10:00" }]))).toBe(
			"Shifts can only be assigned to active students. Check Sam Park's shift on Monday 09:00-10:00",
		);
		expect(await ruleViolationOf(save([samMonday, samMonday]))).toBe(
			"Shifts can only be assigned to active students. Check Sam Park's shift on Monday 09:00-11:00",
		);
		expect(
			await ruleViolationOf(
				save([samMonday, { ...samMonday, startTime: "13:00", endTime: "14:00" }]),
			),
		).toBe(
			"Shifts can only be assigned to active students. Check Sam Park's shift on Monday 13:00-14:00",
		);
		expect(await savedShifts()).toEqual([["Sam Park", 0, "09:00"]]);
	});

	test("cannot be brought back from a schedule that was replaced, or from another semester", async () => {
		const { t, admin, sam, save, samMonday, alexTuesday } = await setup();
		await createSemester(t, { semester: "Fall 2026", startDate: "2026-09-02", endDate: "2026-12-10" });
		await publishSchedule(admin, { semester: "Fall 2026", shifts: [samMonday] });
		await publishSchedule(admin, { shifts: [samMonday] });
		await publishSchedule(admin, { shifts: [alexTuesday] });
		await admin.as.mutation(api.access.revokeAccess, { email: sam.email });

		expect(await ruleViolationOf(save([alexTuesday, samMonday]))).toBe(
			"Shifts can only be assigned to active students. Check Sam Park's shift on Monday 09:00-11:00",
		);
	});

	test("stops the draft from being published until it is deleted, and the refusal says whose it is", async () => {
		const { admin, sam, save, publish, samMonday, alexTuesday } = await setup();
		await publishSchedule(admin, { shifts: [samMonday] });
		await admin.as.mutation(api.access.revokeAccess, { email: sam.email });
		await save([samMonday, alexTuesday]);

		expect(await ruleViolationOf(publish())).toBe(
			"Shifts can only be assigned to active students. Check Sam Park's shift on Monday 09:00-11:00",
		);

		await save([alexTuesday]);
		await publish();

		const published = await admin.as.query(api.schedule.schedule.getScheduleForSemester, {
			semester,
		});

		expect(published?.shifts.map((shift) => shift.userName)).toEqual(["Alex Kim"]);
	});
});

describe("shifts that clash with newly uploaded classes", () => {
	test("can be fixed one at a time", async () => {
		const { save, publish, savedShifts, samMonday, alexTuesday } = await twoClashes();

		await save([{ ...samMonday, startTime: "11:00", endTime: "13:00" }, alexTuesday]);
		expect(await savedShifts()).toEqual([
			["Sam Park", 0, "11:00"],
			["Alex Kim", 1, "13:00"],
		]);

		expect(await ruleViolationOf(publish())).toBe(
			"Shift conflicts with class time for Alex Kim on Tuesday 13:00-15:00",
		);

		await save([{ ...samMonday, startTime: "11:00", endTime: "13:00" }]);
		await publish();
	});

	test("do not let another shift be placed over a class", async () => {
		const { save, samMonday, alexTuesday } = await twoClashes();

		expect(await ruleViolationOf(save([samMonday, { ...alexTuesday, dayOfWeek: 3 }]))).toBe(
			"Shift conflicts with class time for Alex Kim on Thursday 13:00-15:00",
		);
	});
});
