import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { type Backend, createEvent, newBackend, signIn, rejectionOf } from "./support/convex";

afterEach(() => {
	setSystemTime();
});

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
	const eventId = await createEvent(t, admin.userId);
	return { t, admin, student, eventId };
}

function spotsAvailable(t: Backend, eventId: Id<"events">) {
	return t.run(async (ctx) => (await ctx.db.get("events", eventId))?.spotsAvailable);
}

describe("event management", () => {
	test("event managers create events that signed-in users can list", async () => {
		const { t, student } = await setup();
		const manager = await signIn(t, {
			name: "Mia Manager",
			role: "STUDENT",
			canManageEvents: true,
		});

		const eventId = await manager.as.mutation(api.events.createEvent, {
			title: "Career Fair",
			location: "Gym",
			date: "2026-04-01",
			startTime: "09:00",
			endTime: "12:00",
			spotsTotal: 5,
		});

		const events = await student.as.query(api.events.listEvents, {});
		expect(events.map((e) => e._id)).toContain(eventId);
		expect(await t.query(api.events.listEvents, {})).toEqual([]);
	});

	test("plain students cannot create events", async () => {
		const { student } = await setup();
		expect(await rejectionOf(
			student.as.mutation(api.events.createEvent, {
				title: "Party",
				location: "Dorm",
				date: "2026-04-01",
				startTime: "09:00",
				endTime: "12:00",
				spotsTotal: 1,
			}),
		)).toContain("Event management access required");
	});

	test("events must end after they start, on create and update", async () => {
		const { admin, eventId } = await setup();
		expect(await rejectionOf(
			admin.as.mutation(api.events.createEvent, {
				title: "Backwards",
				location: "Hall",
				date: "2026-04-01",
				startTime: "12:00",
				endTime: "12:00",
				spotsTotal: 1,
			}),
		)).toContain("Event end time must be after start time");
		expect(await rejectionOf(
			admin.as.mutation(api.events.updateEvent, { eventId, endTime: "09:00" }),
		)).toContain("endTime must be after startTime");
	});

	test("date range lookup returns events dated inside the range", async () => {
		const { t, admin, student, eventId } = await setup();
		const lastDay = await createEvent(t, admin.userId, { date: "2026-03-31" });
		await createEvent(t, admin.userId, { date: "2026-04-01" });
		await createEvent(t, admin.userId, { date: "2026-02-28" });

		const events = await student.as.query(api.events.getEventsByDateRange, {
			startDate: "2026-03-01",
			endDate: "2026-03-31",
		});
		expect(events.map((e) => e._id)).toEqual([eventId, lastDay]);
	});

	test("upcoming events use today's date in New York, not UTC", async () => {
		// 9pm on March 9 in New York is already March 10 in UTC.
		setSystemTime(new Date("2026-03-10T01:00:00Z"));
		const { t, admin, student } = await setup();
		const tonight = await createEvent(t, admin.userId, { date: "2026-03-09" });
		await createEvent(t, admin.userId, { date: "2026-03-08" });

		const events = await student.as.query(api.events.listUpcomingEvents, {});
		expect(events.map((e) => e._id)).toContain(tonight);
		expect(events.map((e) => e.date)).not.toContain("2026-03-08");
	});

	test("resizing an event recomputes open spots from scheduled signups", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await admin.as.mutation(api.events.updateEvent, { eventId, spotsTotal: 5 });
		expect(await spotsAvailable(t, eventId)).toBe(4);

		await admin.as.mutation(api.events.updateEvent, { eventId, spotsTotal: 1 });
		expect(await spotsAvailable(t, eventId)).toBe(0);
	});

	test("deleting an event removes its signups", async () => {
		const { t, admin, student, eventId } = await setup();
		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});

		await admin.as.mutation(api.events.deleteEvent, { eventId });

		expect(await t.run((ctx) => ctx.db.query("signups").collect())).toEqual([]);
	});
});

describe("event signups", () => {
	test("a student signs up once for a slot inside the event", async () => {
		const { student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ _id: signupId, status: "PENDING" });
		expect(await rejectionOf(
			student.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeSlotStart: "11:00",
				timeSlotEnd: "12:00",
			}),
		)).toContain("You have already signed up for this event");
	});

	test("signing up issues a calendar feed for the student", async () => {
		const { student, eventId } = await setup();
		expect(await student.as.query(api.calendar.getMyCalendarUrl, {})).toBeNull();

		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});

		const feed = await student.as.query(api.calendar.getMyCalendarUrl, {});
		expect(feed?.url).toEndWith(`/calendar/${feed?.token}.ics`);
	});

	test("rejects slots outside the event or ending before they start", async () => {
		const { student, eventId } = await setup();
		expect(await rejectionOf(
			student.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeSlotStart: "09:00",
				timeSlotEnd: "11:00",
			}),
		)).toContain("Time slot must be within event duration");
		expect(await rejectionOf(
			student.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeSlotStart: "11:00",
				timeSlotEnd: "10:00",
			}),
		)).toContain("Time slot start must be before end time");
	});

	test("admins cannot sign up as students", async () => {
		const { admin, eventId } = await setup();
		expect(await rejectionOf(
			admin.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeSlotStart: "10:00",
				timeSlotEnd: "11:00",
			}),
		)).toContain("Student access required");
	});

	test("confirming consumes a spot and unconfirming returns it", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(await spotsAvailable(t, eventId)).toBe(1);

		// Confirming twice must not consume a second spot.
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(await spotsAvailable(t, eventId)).toBe(1);

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: false });
		expect(await spotsAvailable(t, eventId)).toBe(2);
	});

	test("a full event cannot confirm another signup", async () => {
		const { t, admin, student } = await setup();
		const eventId = await createEvent(t, admin.userId, {
			spotsTotal: 1,
			spotsAvailable: 1,
		});
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		const signup = (as: typeof student.as) =>
			as.mutation(api.signups.signupForEvent, {
				eventId,
				timeSlotStart: "10:00",
				timeSlotEnd: "11:00",
			});
		const first = await signup(student.as);
		const second = await signup(other.as);
		await admin.as.mutation(api.signups.confirmSignup, {
			signupId: first,
			confirmed: true,
		});

		expect(
			await rejectionOf(
				admin.as.mutation(api.signups.confirmSignup, {
					signupId: second,
					confirmed: true,
				}),
			),
		).toContain("This event is full");
		expect(await spotsAvailable(t, eventId)).toBe(0);
	});

	test("cancelling a scheduled signup frees its spot", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await student.as.mutation(api.signups.cancelSignup, { signupId });

		expect(await spotsAvailable(t, eventId)).toBe(2);
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toBeNull();
	});

	test("removing a student frees their spot without exceeding capacity", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await admin.as.mutation(api.events.removeStudentFromEvent, {
			eventId,
			studentId: student.userId,
		});

		expect(await spotsAvailable(t, eventId)).toBe(2);
		expect(await rejectionOf(
			admin.as.mutation(api.events.removeStudentFromEvent, {
				eventId,
				studentId: student.userId,
			}),
		)).toContain("Signup not found for this student and event");
	});

	test("students can only edit or cancel their own signups", async () => {
		const { t, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});

		expect(await rejectionOf(
			other.as.mutation(api.signups.editSignupEvent, {
				signupId,
				timeSlotStart: "12:00",
				timeSlotEnd: "13:00",
			}),
		)).toContain("You can only edit your own signups");
		expect(await rejectionOf(
			other.as.mutation(api.signups.cancelSignup, { signupId }),
		)).toContain("You can only cancel your own signups");
	});

	test("editing a confirmed signup sends it back for approval and frees its spot", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await student.as.mutation(api.signups.editSignupEvent, {
			signupId,
			timeSlotStart: "12:00",
			timeSlotEnd: "13:00",
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({
			status: "PENDING",
			timeslots: [{ startTime: "12:00", endTime: "13:00" }],
		});
		expect(await spotsAvailable(t, eventId)).toBe(2);

		// Re-confirming the edited slot consumes exactly one spot again.
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(await spotsAvailable(t, eventId)).toBe(1);
	});

	test("managers see pending counts and full signup lists; students do not", async () => {
		const { t, admin, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeSlotStart: "10:00",
			timeSlotEnd: "11:00",
		});

		expect(
			await admin.as.query(api.signups.getPendingCountsForEvents, {
				eventIds: [eventId],
			}),
		).toEqual({ [eventId]: 1 });
		expect(
			(await admin.as.query(api.signups.getEventSignups, { eventId })).map(
				(s) => s.studentName,
			),
		).toEqual(["Sam Student"]);

		expect(
			await other.as.query(api.signups.getPendingCountsForEvents, {
				eventIds: [eventId],
			}),
		).toEqual({});
		expect(await rejectionOf(
			other.as.query(api.signups.getEventSignups, { eventId }),
		)).toContain("You are not authorized to view signups for this event");
	});
});
