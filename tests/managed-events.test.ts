import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import { createEvent, createSignup, newBackend, signIn } from "./support/convex";

beforeEach(() => {
	setNewYorkTime("2026-03-01 12:00 New York");
});

afterEach(() => {
	setSystemTime();
});

describe("the events a manager looks after", () => {
	test("students and signed-out visitors see no events here", async () => {
		const t = newBackend();
		const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
		const sam = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		await createEvent(t, admin.userId);

		expect(await sam.as.query(api.events.listManagedEvents, {})).toEqual([]);
		expect(await t.query(api.events.listManagedEvents, {})).toEqual([]);
	});

	test("lists past and upcoming events in date and start time order with their pending counts", async () => {
		const t = newBackend();
		const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
		const sam = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const olive = await signIn(t, { name: "Olive Other", role: "STUDENT" });

		const careerFair = await createEvent(t, admin.userId, {
			title: "Career Fair",
			date: "2026-03-10",
			startTime: "13:00",
		});

		await createEvent(t, admin.userId, {
			title: "Last Month's Mixer",
			date: "2026-02-03",
		});

		await createEvent(t, admin.userId, {
			title: "Open House",
			date: "2026-03-10",
			startTime: "09:00",
		});

		await createEvent(t, admin.userId, {
			title: "Last Week's Fair",
			date: "2026-02-25",
		});

		await createSignup(t, { eventId: careerFair, student: sam, status: "PENDING" });
		await createSignup(t, { eventId: careerFair, student: olive, status: "SCHEDULED" });

		const events = await admin.as.query(api.events.listManagedEvents, {});

		expect(events.map(({ title, pendingCount }) => ({ title, pendingCount }))).toEqual([
			{ title: "Last Month's Mixer", pendingCount: 0 },
			{ title: "Last Week's Fair", pendingCount: 0 },
			{ title: "Open House", pendingCount: 0 },
			{ title: "Career Fair", pendingCount: 1 },
		]);
	});

	test("signups still waiting on past events are counted, and those of a deleted event are not", async () => {
		const t = newBackend();
		const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
		const sam = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		const pastFair = await createEvent(t, admin.userId, {
			title: "Last Week's Fair",
			date: "2026-02-25",
		});

		const cancelled = await createEvent(t, admin.userId, { title: "Cancelled Fair" });

		await createSignup(t, { eventId: pastFair, student: sam, status: "PENDING" });
		await createSignup(t, { eventId: cancelled, student: sam, status: "PENDING" });
		await t.run((ctx) => ctx.db.delete("events", cancelled));

		const events = await admin.as.query(api.events.listManagedEvents, {});

		expect(events.map(({ title, pendingCount }) => ({ title, pendingCount }))).toEqual([
			{ title: "Last Week's Fair", pendingCount: 1 },
		]);
	});

	test("a manager with thousands of events still sees who is waiting", async () => {
		const t = newBackend({ transactionLimits: true });
		const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
		const sam = await signIn(t, { name: "Sam Student", role: "STUDENT" });

		await t.run((ctx) =>
			Promise.all(
				Array.from({ length: 4200 }, () =>
					ctx.db.insert("events", {
						title: "Open House",
						location: "Main Hall",
						date: "2026-03-10",
						startTime: "10:00",
						endTime: "14:00",
						spotsTotal: 2,
						spotsAvailable: 2,
						updatedAt: 0,
						createdBy: admin.userId,
					}),
				),
			),
		);

		const careerFair = await createEvent(t, admin.userId, {
			title: "Career Fair",
			date: "2026-03-11",
		});

		await createSignup(t, { eventId: careerFair, student: sam, status: "PENDING" });

		const events = await admin.as.query(api.events.listManagedEvents, {});

		expect(events).toHaveLength(4201);
		expect(events.at(-1)).toMatchObject({ title: "Career Fair", pendingCount: 1 });
	});

	test("event managers see the same list as admins", async () => {
		const t = newBackend();
		const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });

		const manager = await signIn(t, {
			name: "Eve Manager",
			role: "STUDENT",
			canManageEvents: true,
		});

		await createEvent(t, admin.userId, { title: "Last Week's Fair", date: "2026-02-25" });

		const events = await manager.as.query(api.events.listManagedEvents, {});

		expect(events.map((event) => event.title)).toEqual(["Last Week's Fair"]);
	});
});
