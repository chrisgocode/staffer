import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setNewYorkTime } from "./support/clock";
import { type Backend, createEvent, createSignup, newBackend, signIn, rejectionOf } from "./support/convex";

const TEN_PM_MARCH_10_IN_NEW_YORK = "2026-03-10 22:00 New York";

const THE_DAY_AFTER_THE_MARCH_10_EVENT = "2026-03-11 08:00 New York";

const BEFORE_THE_MARCH_10_FIXTURE_EVENTS = "2026-03-01 12:00 New York";

beforeEach(() => {
	setNewYorkTime(BEFORE_THE_MARCH_10_FIXTURE_EVENTS);
});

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
		)).toContain("Event end time must be after start time");
	});

	test("event dates and times must be real YYYY-MM-DD and zero-padded HH:MM", async () => {
		const { admin, eventId } = await setup();

		const base = {
			title: "Open House",
			location: "Main Hall",
			date: "2026-04-01",
			startTime: "09:00",
			endTime: "11:00",
			spotsTotal: 2,
		};

		const errors = await Promise.all(
			[
				{ date: "2026-02-30" },
				{ date: "04/01/2026" },
				{ startTime: "9:00" },
				{ endTime: "11:00pm" },
			].map((bad) =>
				rejectionOf(admin.as.mutation(api.events.createEvent, { ...base, ...bad })),
			),
		);

		expect(errors.map((error) => /Invalid (date|time)/.exec(error)?.[0])).toEqual([
			"Invalid date",
			"Invalid date",
			"Invalid time",
			"Invalid time",
		]);
		expect(
			await rejectionOf(
				admin.as.mutation(api.events.updateEvent, { eventId, date: "tomorrow" }),
			),
		).toContain("Invalid date");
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
		setNewYorkTime("2026-03-09 21:00 New York");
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
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await admin.as.mutation(api.events.updateEvent, { eventId, spotsTotal: 5 });
		expect(await spotsAvailable(t, eventId)).toBe(4);

		await admin.as.mutation(api.events.updateEvent, { eventId, spotsTotal: 1 });
		expect(await spotsAvailable(t, eventId)).toBe(0);
	});

	test("an event's hours cannot move away from slots students already chose", async () => {
		const { admin, student, eventId } = await setup();
		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		expect(
			await rejectionOf(
				admin.as.mutation(api.events.updateEvent, {
					eventId,
					startTime: "12:00",
					endTime: "15:00",
				}),
			),
		).toContain("1 signup falls outside 12:00-15:00");

		await admin.as.mutation(api.events.updateEvent, {
			eventId,
			startTime: "09:00",
			endTime: "11:00",
		});
		const [event] = await admin.as.query(api.events.listEvents, {});
		expect([event.startTime, event.endTime]).toEqual(["09:00", "11:00"]);
	});

	test("deleting an event removes its signups", async () => {
		const { t, admin, student, eventId } = await setup();
		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.events.deleteEvent, { eventId });

		expect(await t.run((ctx) => ctx.db.query("signups").collect())).toEqual([]);
	});
});

describe("one event's page", () => {
	test("an event manager gets the event together with its signups, and only that event's", async () => {
		const { t, admin, student, eventId } = await setup();
		const manager = await signIn(t, { name: "Mia Manager", role: "STUDENT", canManageEvents: true });
		const otherEventId = await createEvent(t, admin.userId, { title: "Coffee Hour" });

		await createSignup(t, { eventId, student, status: "PENDING" });
		await createSignup(t, { eventId: otherEventId, student: manager, status: "SCHEDULED" });

		const page = await manager.as.query(api.events.getManagedEvent, { eventId });

		expect(page?.event).toMatchObject({ _id: eventId, title: "Open House" });
		expect(page?.signups.map((signup) => signup.studentName)).toEqual(["Sam Student"]);
	});

	test("a mistyped link, a deleted event and another record's id find nothing instead of failing", async () => {
		const { t, admin, eventId } = await setup();
		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(await admin.as.query(api.events.getManagedEvent, { eventId: "not-an-event" })).toBeNull();
		expect(await admin.as.query(api.events.getManagedEvent, { eventId })).toBeNull();
		expect(await admin.as.query(api.events.getManagedEvent, { eventId: admin.userId })).toBeNull();
	});

	test("signed-out and revoked people get nothing", async () => {
		const { t, eventId } = await setup();
		const revoked = await signIn(t, { name: "Rae Revoked", role: "ADMIN", status: "REVOKED" });

		expect(await t.query(api.events.getManagedEvent, { eventId })).toBeNull();
		expect(await revoked.as.query(api.events.getManagedEvent, { eventId })).toBeNull();
	});

	test("a student who doesn't manage events cannot open it", async () => {
		const { student, eventId } = await setup();

		expect(await rejectionOf(student.as.query(api.events.getManagedEvent, { eventId }))).toContain(
			"You are not authorized to view signups for this event",
		);
	});
});

describe("event signups", () => {
	test("a student signs up once for a slot inside the event", async () => {
		const { student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ _id: signupId, status: "PENDING" });
		expect(await rejectionOf(
			student.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeslots: [{ startTime: "11:00", endTime: "12:00" }],
			}),
		)).toContain("You have already signed up for this event");
	});

	test("signing up keeps the student's existing calendar feed", async () => {
		const { student, eventId } = await setup();
		const before = await student.as.query(api.calendar.getMyCalendarUrl, {});

		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		const after = await student.as.query(api.calendar.getMyCalendarUrl, {});

		expect(after?.url).toEndWith(`/calendar/${after?.token}.ics`);
		expect(after).toEqual(before);
	});

	test("rejects slots outside the event or ending before they start", async () => {
		const { student, eventId } = await setup();
		expect(await rejectionOf(
			student.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeslots: [{ startTime: "09:00", endTime: "11:00" }],
			}),
		)).toContain("Time slot must be within event duration");
		expect(await rejectionOf(
			student.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeslots: [{ startTime: "11:00", endTime: "10:00" }],
			}),
		)).toContain("Time slot start must be before end time");
	});

	test("a signup stores one slot or two, in time order", async () => {
		const { t, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });

		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ timeslots: [{ startTime: "10:00", endTime: "11:00" }] });

		await other.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [
				{ startTime: "13:00", endTime: "14:00" },
				{ startTime: "10:00", endTime: "13:00" },
			],
		});
		expect(
			await other.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({
			timeslots: [
				{ startTime: "10:00", endTime: "13:00" },
				{ startTime: "13:00", endTime: "14:00" },
			],
		});
	});

	test("rejects two slots that overlap", async () => {
		const { t, student, eventId } = await setup();

		expect(
			await rejectionOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [
						{ startTime: "10:00", endTime: "12:00" },
						{ startTime: "11:00", endTime: "13:00" },
					],
				}),
			),
		).toContain("Time slots must not overlap");
		expect(
			await rejectionOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [
						{ startTime: "10:00", endTime: "14:00" },
						{ startTime: "11:00", endTime: "12:00" },
					],
				}),
			),
		).toContain("Time slots must not overlap");
		expect(await t.run((ctx) => ctx.db.query("signups").collect())).toEqual([]);
	});

	test("rejects no slots and more than two", async () => {
		const { student, eventId } = await setup();

		expect(
			await rejectionOf(
				student.as.mutation(api.signups.signupForEvent, { eventId, timeslots: [] }),
			),
		).toContain("A signup takes 1 or 2 time slots, got 0");
		expect(
			await rejectionOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [
						{ startTime: "10:00", endTime: "11:00" },
						{ startTime: "11:00", endTime: "12:00" },
						{ startTime: "12:00", endTime: "13:00" },
					],
				}),
			),
		).toContain("A signup takes 1 or 2 time slots, got 3");
	});

	test("each of two slots must sit inside the event", async () => {
		const { student, eventId } = await setup();

		expect(
			await rejectionOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [
						{ startTime: "10:00", endTime: "11:00" },
						{ startTime: "14:00", endTime: "16:00" },
					],
				}),
			),
		).toContain("Time slot must be within event duration");
	});

	test("signup slots must be zero-padded HH:MM times", async () => {
		const { student, eventId } = await setup();
		expect(
			await rejectionOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [{ startTime: "10:00", endTime: "11:00x" }],
				}),
			),
		).toContain("Invalid time");
	});

	test("past events take no new signups or slot changes", async () => {
		const { t, admin, student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		const past = await createEvent(t, admin.userId, { date: "2026-02-27" });
		setNewYorkTime(TEN_PM_MARCH_10_IN_NEW_YORK);

		const sameDay = await student.as.mutation(api.signups.signupForEvent, {
			eventId: await createEvent(t, admin.userId, { date: "2026-03-10" }),
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		expect(sameDay).toBeDefined();

		setNewYorkTime(THE_DAY_AFTER_THE_MARCH_10_EVENT);
		expect(
			await rejectionOf(
				student.as.mutation(api.signups.signupForEvent, {
					eventId: past,
					timeslots: [{ startTime: "10:00", endTime: "11:00" }],
				}),
			),
		).toContain("This event has already happened");
		expect(
			await rejectionOf(
				student.as.mutation(api.signups.editSignupEvent, {
					signupId,
					timeslots: [{ startTime: "12:00", endTime: "13:00" }],
				}),
			),
		).toContain("This event has already happened");
	});

	test("students cannot cancel a signup once its event has passed", async () => {
		const { t, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "SCHEDULED" });

		setNewYorkTime(THE_DAY_AFTER_THE_MARCH_10_EVENT);
		expect(
			await rejectionOf(student.as.mutation(api.signups.cancelSignup, { signupId })),
		).toContain("This event has already happened");
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ status: "SCHEDULED" });
		expect(await spotsAvailable(t, eventId)).toBe(1);
	});

	test("students can still cancel on the day of the event", async () => {
		const { student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		setNewYorkTime(TEN_PM_MARCH_10_IN_NEW_YORK);
		await student.as.mutation(api.signups.cancelSignup, { signupId });
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toBeNull();
	});

	test("managers can still confirm and unconfirm signups after the event", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });

		setNewYorkTime(THE_DAY_AFTER_THE_MARCH_10_EVENT);

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ status: "SCHEDULED" });
		expect(await spotsAvailable(t, eventId)).toBe(1);

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: false });
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ status: "PENDING" });
		expect(await spotsAvailable(t, eventId)).toBe(2);
	});

	test("managers can still remove signups after the event", async () => {
		const { t, admin, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });

		const [removed, deleted] = await Promise.all(
			[student.as, other.as].map((as) =>
				as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [{ startTime: "10:00", endTime: "11:00" }],
				}),
			),
		);

		await admin.as.mutation(api.signups.confirmSignup, {
			signupId: removed,
			confirmed: true,
		});
		await admin.as.mutation(api.signups.confirmSignup, {
			signupId: deleted,
			confirmed: true,
		});

		setNewYorkTime(THE_DAY_AFTER_THE_MARCH_10_EVENT);

		await admin.as.mutation(api.events.removeStudentFromEvent, {
			eventId,
			studentId: student.userId,
		});
		expect(await spotsAvailable(t, eventId)).toBe(1);

		await admin.as.mutation(api.signups.deleteSignup, { signupId: deleted });
		expect(await spotsAvailable(t, eventId)).toBe(2);
		expect(await t.run((ctx) => ctx.db.query("signups").collect())).toEqual([]);
	});

	test("confirming a signup whose event no longer exists fails and changes nothing", async () => {
		const { t, admin, student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await t.run((ctx) => ctx.db.delete("events", eventId));

		expect(
			await rejectionOf(
				admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true }),
			),
		).toContain("Event not found");
		expect(
			(await t.run((ctx) => ctx.db.get("signups", signupId)))?.status,
		).toBe("PENDING");
	});

	test("admins cannot sign up as students", async () => {
		const { admin, eventId } = await setup();
		expect(await rejectionOf(
			admin.as.mutation(api.signups.signupForEvent, {
				eventId,
				timeslots: [{ startTime: "10:00", endTime: "11:00" }],
			}),
		)).toContain("Student access required");
	});

	test("confirming consumes a spot and unconfirming returns it", async () => {
		const { t, admin, student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(await spotsAvailable(t, eventId)).toBe(1);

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
				timeslots: [{ startTime: "10:00", endTime: "11:00" }],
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

	test("capacity cannot shrink below the students already confirmed", async () => {
		const { t, admin, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });

		const signupIds = await Promise.all(
			[student.as, other.as].map((as) =>
				as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [{ startTime: "10:00", endTime: "11:00" }],
				}),
			),
		);

		await Promise.all(
			signupIds.map((signupId) =>
				admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true }),
			),
		);

		expect(
			await rejectionOf(
				admin.as.mutation(api.events.updateEvent, { eventId, spotsTotal: 1 }),
			),
		).toContain("2 students are already confirmed");
		expect(await spotsAvailable(t, eventId)).toBe(0);
	});

	test("open spots stay in step with confirmed signups after a cancellation", async () => {
		const { t, admin, student } = await setup();

		const eventId = await createEvent(t, admin.userId, {
			spotsTotal: 1,
			spotsAvailable: 1,
		});

		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		const third = await signIn(t, { name: "Theo Third", role: "STUDENT" });

		const ids = await Promise.all(
			[student.as, other.as, third.as].map((as) =>
				as.mutation(api.signups.signupForEvent, {
					eventId,
					timeslots: [{ startTime: "10:00", endTime: "11:00" }],
				}),
			),
		);

		await t.run(async (ctx) => {
			await Promise.all(
				ids
					.slice(0, 2)
					.map((id) => ctx.db.patch("signups", id, { status: "SCHEDULED" })),
			);
		});

		await student.as.mutation(api.signups.cancelSignup, { signupId: ids[0] });

		expect(await spotsAvailable(t, eventId)).toBe(0);
		expect(
			await rejectionOf(
				admin.as.mutation(api.signups.confirmSignup, {
					signupId: ids[2],
					confirmed: true,
				}),
			),
		).toContain("This event is full");
	});

	test("cancelling a scheduled signup frees its spot", async () => {
		const { t, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "SCHEDULED" });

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
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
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

	test("rejecting a pending signup removes it and leaves the open spots unchanged", async () => {
		const { t, admin, student, eventId } = await setup();

		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.events.removeStudentFromEvent, {
			eventId,
			studentId: student.userId,
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toBeNull();
		expect(await spotsAvailable(t, eventId)).toBe(2);
	});

	test("a rejected student can sign up again while spots are open", async () => {
		const { admin, student, eventId } = await setup();

		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});
		await admin.as.mutation(api.events.removeStudentFromEvent, {
			eventId,
			studentId: student.userId,
		});

		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "12:00", endTime: "13:00" }],
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ status: "PENDING" });
	});

	test("a student cannot reject another student's signup", async () => {
		const { t, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });

		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		expect(
			await rejectionOf(
				other.as.mutation(api.events.removeStudentFromEvent, {
					eventId,
					studentId: student.userId,
				}),
			),
		).toContain("Event management access required");
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ status: "PENDING" });
	});

	test("a refused reject reaches the browser with its reason", async () => {
		const { t, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });

		return expect(
			other.as.mutation(api.events.removeStudentFromEvent, {
				eventId,
				studentId: student.userId,
			}),
		).rejects.toMatchObject({ data: "Event management access required" });
	});

	test("rejecting a signup that is already gone tells the manager why", async () => {
		const { admin, student, eventId } = await setup();

		return expect(
			admin.as.mutation(api.events.removeStudentFromEvent, {
				eventId,
				studentId: student.userId,
			}),
		).rejects.toMatchObject({
			data: "Signup not found for this student and event",
		});
	});

	test("students can only edit or cancel their own signups", async () => {
		const { t, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		expect(await rejectionOf(
			other.as.mutation(api.signups.editSignupEvent, {
				signupId,
				timeslots: [{ startTime: "12:00", endTime: "13:00" }],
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
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await student.as.mutation(api.signups.editSignupEvent, {
			signupId,
			timeslots: [{ startTime: "12:00", endTime: "13:00" }],
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({
			status: "PENDING",
			timeslots: [{ startTime: "12:00", endTime: "13:00" }],
		});
		expect(await spotsAvailable(t, eventId)).toBe(2);

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(await spotsAvailable(t, eventId)).toBe(1);
	});

	test("saving the same times again keeps a confirmed signup confirmed and its spot taken", async () => {
		const { t, admin, student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "13:00" },
			],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await student.as.mutation(api.signups.editSignupEvent, {
			signupId,
			timeslots: [
				{ startTime: "12:00", endTime: "13:00" },
				{ startTime: "10:00", endTime: "11:00" },
			],
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({
			status: "SCHEDULED",
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "13:00" },
			],
		});
		expect(await spotsAvailable(t, eventId)).toBe(1);
	});

	test("changing only one of two slots sends a confirmed signup back for approval", async () => {
		const { t, admin, student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "13:00" },
			],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		await student.as.mutation(api.signups.editSignupEvent, {
			signupId,
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "13:30" },
			],
		});

		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ status: "PENDING" });
		expect(await spotsAvailable(t, eventId)).toBe(2);
	});

	test("editing replaces every slot and validates the new ones", async () => {
		const { student, eventId } = await setup();

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "13:00" },
			],
		});

		await student.as.mutation(api.signups.editSignupEvent, {
			signupId,
			timeslots: [{ startTime: "13:00", endTime: "14:00" }],
		});
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({ timeslots: [{ startTime: "13:00", endTime: "14:00" }] });

		await student.as.mutation(api.signups.editSignupEvent, {
			signupId,
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "14:00" },
			],
		});
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "14:00" },
			],
		});

		expect(
			await rejectionOf(
				student.as.mutation(api.signups.editSignupEvent, {
					signupId,
					timeslots: [
						{ startTime: "10:00", endTime: "12:00" },
						{ startTime: "11:00", endTime: "13:00" },
					],
				}),
			),
		).toContain("Time slots must not overlap");
		expect(
			await rejectionOf(
				student.as.mutation(api.signups.editSignupEvent, { signupId, timeslots: [] }),
			),
		).toContain("A signup takes 1 or 2 time slots, got 0");
		expect(
			await student.as.query(api.signups.isSignedUpForEvent, { eventId }),
		).toMatchObject({
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:00", endTime: "14:00" },
			],
		});
	});

	test("managers see pending counts and full signup lists; students do not", async () => {
		const { t, admin, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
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

describe("pending signup count", () => {
	test("an admin's count covers every pending signup on upcoming events and ignores scheduled and past ones", async () => {
		const { t, admin, student, eventId } = await setup();
		const other = await signIn(t, { name: "Olive Other", role: "STUDENT" });
		const secondEventId = await createEvent(t, admin.userId, { title: "Career Fair" });
		const pastEventId = await createEvent(t, admin.userId, { date: "2026-02-20" });

		await createSignup(t, { eventId, student, status: "PENDING" });
		await createSignup(t, { eventId: secondEventId, student, status: "PENDING" });
		await createSignup(t, { eventId: secondEventId, student: other, status: "SCHEDULED" });
		await createSignup(t, { eventId: pastEventId, student, status: "PENDING" });

		expect(await admin.as.query(api.signups.getPendingSignupCount, {})).toBe(2);
	});

	test("an event manager sees the same count as an admin", async () => {
		const { t, student, eventId } = await setup();

		const manager = await signIn(t, {
			name: "Mia Manager",
			role: "STUDENT",
			canManageEvents: true,
		});

		await createSignup(t, { eventId, student, status: "PENDING" });

		expect(await manager.as.query(api.signups.getPendingSignupCount, {})).toBe(1);
	});

	test("a plain student and a signed-out visitor see no pending count", async () => {
		const { t, student, eventId } = await setup();

		await createSignup(t, { eventId, student, status: "PENDING" });

		expect(await student.as.query(api.signups.getPendingSignupCount, {})).toBe(0);
		expect(await t.query(api.signups.getPendingSignupCount, {})).toBe(0);
	});

	test("approving the last pending signup brings the count to zero", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		expect(await admin.as.query(api.signups.getPendingSignupCount, {})).toBe(0);
	});
});

test("calendar cards only receive scheduled first names, in roster order", async () => {
	const { t, student, eventId, admin } = await setup();
	const other = await signIn(t, { name: "Maya Chen", role: "STUDENT" });
	const waiting = await signIn(t, { name: "Jordan Lee", role: "STUDENT" });
	await createSignup(t, { student, eventId, status: "SCHEDULED" });
	await createSignup(t, { student: waiting, eventId, status: "PENDING" });
	await createSignup(t, { student: other, eventId, status: "SCHEDULED" });
	const args = { eventIds: [eventId, eventId] };

	expect(await student.as.query(api.signups.calendarNames, args)).toEqual({ [eventId]: "Sam, Maya" });
	expect(await admin.as.query(api.signups.calendarNames, args)).toEqual({ [eventId]: "Sam, Maya" });
	expect(await t.query(api.signups.calendarNames, args)).toEqual({});
});

test("student signup summaries exclude other students and event metadata", async () => {
	const { t, student, eventId, admin } = await setup();
	const signupId = await createSignup(t, { student, eventId, status: "PENDING" });

	expect(await student.as.query(api.signups.mySignupSummaries, {})).toEqual([{
		_id: signupId, eventId, status: "PENDING", timeslots: [{ startTime: "10:00", endTime: "11:00" }],
	}]);
	expect(await admin.as.query(api.signups.mySignupSummaries, {})).toEqual([]);
	expect(await t.query(api.signups.mySignupSummaries, {})).toEqual([]);
});

describe("an event opened from a link", () => {
	test("a student opens a past event by its link", async () => {
		const { t, admin, student } = await setup();
		const past = await createEvent(t, admin.userId, { title: "Winter Welcome", date: "2020-01-15" });

		expect(await student.as.query(api.events.getEvent, { eventId: past })).toMatchObject({
			_id: past,
			title: "Winter Welcome",
		});
	});

	test("a mistyped link, a deleted event and another record's id find nothing", async () => {
		const { t, student, eventId } = await setup();
		await t.run((ctx) => ctx.db.delete("events", eventId));

		const found = await Promise.all(
			["not-an-event", eventId, student.userId].map((id) =>
				student.as.query(api.events.getEvent, { eventId: id }),
			),
		);

		expect(found).toEqual([null, null, null]);
	});

	test("signed-out and revoked people get nothing", async () => {
		const { t, eventId } = await setup();
		const revoked = await signIn(t, { name: "Rae Revoked", role: "STUDENT", status: "REVOKED" });

		expect(await t.query(api.events.getEvent, { eventId })).toBeNull();
		expect(await revoked.as.query(api.events.getEvent, { eventId })).toBeNull();
	});
});
