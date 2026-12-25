import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import {
	createEvent,
	createSemester,
	createSignup,
	newBackend,
	ruleViolationOf,
	signIn,
	studentWithClasses,
} from "./support/convex";

beforeEach(() => {
	setNewYorkTime("2026-03-01 12:00 New York");
});

afterEach(() => {
	setSystemTime();
});

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
	const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
	const eventId = await createEvent(t, admin.userId);

	return { t, admin, student, other, eventId };
}

const hours = (startTime: string, endTime: string) => ({
	title: "Backwards",
	location: "Hall",
	date: "2026-04-01",
	startTime,
	endTime,
	spotsTotal: 1,
});

const tenToEleven = [{ startTime: "10:00", endTime: "11:00" }];

describe("permission rejections tell the caller what access they lack", () => {
	test("a signed-out visitor is told active access is required", async () => {
		const { t, eventId } = await setup();

		expect(
			await ruleViolationOf(
				t.mutation(api.signups.signupForEvent, { eventId, timeslots: tenToEleven }),
			),
		).toBe("Active access required");
	});

	test("an admin who tries to sign up is told student access is required", async () => {
		const { admin, eventId } = await setup();

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.signups.signupForEvent, { eventId, timeslots: tenToEleven }),
			),
		).toBe("Student access required");
	});

	test("a student who tries to save a schedule draft is told admin access is required", async () => {
		const { student } = await setup();

		expect(
			await ruleViolationOf(
				student.as.mutation(api.schedule.drafts.saveScheduleDraft, {
					semester: "Spring 2026",
					shifts: [],
				}),
			),
		).toBe("Admin access required");
	});

	test("a student without event management who creates an event is told so", async () => {
		const { student } = await setup();

		expect(
			await ruleViolationOf(
				student.as.mutation(api.events.createEvent, {
					title: "Party",
					location: "Dorm",
					date: "2026-04-01",
					startTime: "09:00",
					endTime: "12:00",
					spotsTotal: 1,
				}),
			),
		).toBe("Event management access required");
	});
});

describe("event rejections explain themselves", () => {
	test("an event cannot end at or before its start when created", async () => {
		const { admin } = await setup();

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.events.createEvent, hours("12:00", "12:00")),
			),
		).toBe("Event end time must be after start time");
	});

	test("an event cannot be moved to end before it starts", async () => {
		const { admin, eventId } = await setup();

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.events.updateEvent, { eventId, endTime: "09:00" }),
			),
		).toBe("Event end time must be after start time");
	});

	test("editing an event someone else already deleted says it was not found", async () => {
		const { t, admin, eventId } = await setup();
		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.events.updateEvent, { eventId, title: "Renamed" }),
			),
		).toBe("Event not found");
	});

	test("deleting an event someone else already deleted says it was not found", async () => {
		const { t, admin, eventId } = await setup();
		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(
			await ruleViolationOf(admin.as.mutation(api.events.deleteEvent, { eventId })),
		).toBe("Event not found");
	});

	test("removing a student from a deleted event says the event was not found", async () => {
		const { t, admin, student, eventId } = await setup();
		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.events.removeStudentFromEvent, {
					eventId,
					studentId: student.userId,
				}),
			),
		).toBe("Event not found");
	});

	test("removing a student who never signed up says there is no such signup", async () => {
		const { admin, student, eventId } = await setup();

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.events.removeStudentFromEvent, {
					eventId,
					studentId: student.userId,
				}),
			),
		).toBe("Signup not found for this student and event");
	});
});

describe("signup rejections explain themselves", () => {
	test("a slot outside the event's hours is refused", async () => {
		const { student, eventId } = await setup();

		expect(
			await ruleViolationOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [{ startTime: "09:00", endTime: "11:00" }],
				}),
			),
		).toBe("Time slot must be within event duration");
	});

	test("a slot that ends before it starts is refused", async () => {
		const { student, eventId } = await setup();

		expect(
			await ruleViolationOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [{ startTime: "12:00", endTime: "11:00" }],
				}),
			),
		).toBe("Time slot start must be before end time");
	});

	test("signing up for a deleted event says it was not found", async () => {
		const { t, student, eventId } = await setup();
		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(
			await ruleViolationOf(
				student.as.mutation(api.signups.signupForEvent, { eventId, timeslots: tenToEleven }),
			),
		).toBe("Event not found");
	});

	test("a student cannot sign up for the same event twice", async () => {
		const { student, eventId } = await setup();
		await student.as.mutation(api.signups.signupForEvent, { eventId, timeslots: tenToEleven });

		expect(
			await ruleViolationOf(
				student.as.mutation(api.signups.signupForEvent, { eventId, timeslots: tenToEleven }),
			),
		).toBe("You have already signed up for this event");
	});

	test("editing or cancelling a signup that is gone says it was not found", async () => {
		const { t, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
		await t.run((ctx) => ctx.db.delete("signups", signupId));

		expect(
			await ruleViolationOf(
				student.as.mutation(api.signups.editSignupEvent, {
					signupId,
					timeslots: tenToEleven,
				}),
			),
		).toBe("Signup not found");
		expect(
			await ruleViolationOf(student.as.mutation(api.signups.cancelSignup, { signupId })),
		).toBe("Signup not found");
	});

	test("a student cannot edit or cancel another student's signup", async () => {
		const { t, student, other, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });

		expect(
			await ruleViolationOf(
				other.as.mutation(api.signups.editSignupEvent, { signupId, timeslots: tenToEleven }),
			),
		).toBe("You can only edit your own signups");
		expect(
			await ruleViolationOf(other.as.mutation(api.signups.cancelSignup, { signupId })),
		).toBe("You can only cancel your own signups");
	});

	test("a manager confirming or deleting a signup that is gone is told so", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
		await t.run((ctx) => ctx.db.delete("signups", signupId));

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true }),
			),
		).toBe("Signup not found");
		expect(
			await ruleViolationOf(admin.as.mutation(api.signups.deleteSignup, { signupId })),
		).toBe("Signup not found");
	});

	test("confirming a signup whose event is gone says the event was not found", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true }),
			),
		).toBe("Event not found");
	});

	test("a student cannot read another event's signup list", async () => {
		const { other, eventId } = await setup();

		expect(
			await ruleViolationOf(other.as.query(api.signups.getEventSignups, { eventId })),
		).toBe("You are not authorized to view signups for this event");
	});

	test("reading the signups of a deleted event says it was not found", async () => {
		const { t, admin, eventId } = await setup();
		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(
			await ruleViolationOf(admin.as.query(api.signups.getEventSignups, { eventId })),
		).toBe("Event not found");
	});
});

async function publishing() {
	const { t, admin, student } = await setup();
	await createSemester(t);

	const publish = (shift: {
		userId: typeof student.userId;
		dayOfWeek: number;
		startTime: string;
		endTime: string;
	}) =>
		admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
			semester: "Spring 2026",
			shifts: [shift],
		});

	return { t, admin, student, publish };
}


describe("staff schedule rejections explain themselves", () => {
	test("a shift on a weekend is refused", async () => {
		const { student, publish } = await publishing();

		expect(
			await ruleViolationOf(
				publish({ userId: student.userId, dayOfWeek: 5, startTime: "09:00", endTime: "10:00" }),
			),
		).toBe("Invalid dayOfWeek: 5. Must be an integer between 0 (Monday) and 4 (Friday).");
	});

	test("a shift time that is not zero-padded HH:MM is refused", async () => {
		const { student, publish } = await publishing();

		expect(
			await ruleViolationOf(
				publish({ userId: student.userId, dayOfWeek: 0, startTime: "9:00", endTime: "13:00" }),
			),
		).toBe("Invalid shift time: 9:00. Expected HH:MM.");
	});

	test("a shift must end after it starts", async () => {
		const { student, publish } = await publishing();

		expect(
			await ruleViolationOf(
				publish({ userId: student.userId, dayOfWeek: 0, startTime: "10:00", endTime: "10:00" }),
			),
		).toBe("Shift must end after it starts");
	});

	test("a shift cannot be given to an administrator", async () => {
		const { admin, publish } = await publishing();

		expect(
			await ruleViolationOf(
				publish({ userId: admin.userId, dayOfWeek: 0, startTime: "09:00", endTime: "10:00" }),
			),
		).toBe("Shifts can only be assigned to active students. Check Ada Admin's shift on Monday 09:00-10:00");
	});

	test("a shift cannot be given to someone who does not exist", async () => {
		const { t, student, publish } = await publishing();
		await t.run((ctx) => ctx.db.delete("users", student.userId));

		expect(
			await ruleViolationOf(
				publish({ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "10:00" }),
			),
		).toBe(`User not found: ${student.userId}`);
	});

	test("a shift that collides with a student's class is refused", async () => {
		const { t, admin } = await setup();
		await createSemester(t);
		const classmate = await studentWithClasses(t, "Tia Tuesday");

		expect(
			await ruleViolationOf(
				admin.as.mutation(api.schedule.drafts.saveScheduleDraft, {
					semester: "Spring 2026",
					shifts: [
						{ userId: classmate.userId, dayOfWeek: 2, startTime: "13:00", endTime: "15:00" },
					],
				}),
			),
		).toBe("Shift conflicts with class time for Tia Tuesday on Wednesday 13:00-15:00");
	});
});
