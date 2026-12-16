import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import { type Backend, createEvent, createSemester, createSignup, newBackend, rejectionOf, signIn } from "./support/convex";
import { fakePostHog } from "./support/posthog";

const postHog = fakePostHog();

beforeEach(() => {
	setNewYorkTime("2026-03-01 12:00 New York");
	postHog.connect();
});

afterEach(() => {
	setSystemTime();
});

const MORNING_SLOT = [{ startTime: "10:00", endTime: "11:00" }];

async function recorded(t: Backend) {
	await t.finishAllScheduledFunctions(() => {});

	return postHog.sent.map(({ event, distinct_id, properties }) => ({
		event,
		distinct_id,
		properties: Object.fromEntries(Object.entries(properties).filter(([name]) => !name.startsWith("$"))),
	}));
}

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Ada Admin", role: "ADMIN" });
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT", classSchedule: [] });
	const eventId = await createEvent(t, admin.userId);

	return { t, admin, student, eventId };
}

describe("feature usage", () => {
	test("a student's signup is recorded for that student and event", async () => {
		const { t, student, eventId } = await setup();

		await student.as.mutation(api.signups.signupForEvent, { eventId, timeslots: MORNING_SLOT });

		expect(await recorded(t)).toEqual([
			{ event: "signup_requested", distinct_id: student.userId, properties: { event_id: eventId } },
		]);
	});

	test("a signup the app refuses is not recorded", async () => {
		const { t, student, eventId } = await setup();
		await student.as.mutation(api.signups.signupForEvent, { eventId, timeslots: MORNING_SLOT });

		expect(await rejectionOf(student.as.mutation(api.signups.signupForEvent, { eventId, timeslots: MORNING_SLOT }))).toBe(
			"You have already signed up for this event",
		);

		expect((await recorded(t)).map(({ event }) => event)).toEqual(["signup_requested"]);
	});

	test("a calendar feed counts as subscribed the first time a calendar app fetches it, with which app", async () => {
		const { t, student } = await setup();
		const feed = await student.as.mutation(api.calendar.generateCalendarToken, {});
		const fromGoogle = { headers: { "User-Agent": "Google-Calendar-Importer" } };

		await t.fetch(`/calendar/${feed?.token}.ics`, fromGoogle);
		await t.fetch(`/calendar/${feed?.token}.ics`, fromGoogle);

		expect(await recorded(t)).toEqual([
			{ event: "calendar_feed_created", distinct_id: student.userId, properties: {} },
			{
				event: "calendar_feed_subscribed",
				distinct_id: student.userId,
				properties: { calendar_client: "google", user_agent: "Google-Calendar-Importer" },
			},
			{ event: "calendar_feed_synced", distinct_id: student.userId, properties: { calendar_client: "google" } },
		]);
	});

	test("a subscribed calendar is recorded as synced at most once a day in New York", async () => {
		const { t, student } = await setup();
		const feed = await student.as.mutation(api.calendar.generateCalendarToken, {});
		const fromIphone = { headers: { "User-Agent": "iOS/17.4.1 (21E236) dataaccessd/1.0" } };

		await t.fetch(`/calendar/${feed?.token}.ics`, fromIphone);
		setNewYorkTime("2026-03-01 23:30 New York");
		await t.fetch(`/calendar/${feed?.token}.ics`, fromIphone);
		setNewYorkTime("2026-03-02 00:15 New York");
		await t.fetch(`/calendar/${feed?.token}.ics`, fromIphone);

		const syncs = (await recorded(t)).filter(({ event }) => event === "calendar_feed_synced");

		expect(syncs.map(({ properties }) => properties)).toEqual([{ calendar_client: "apple" }, { calendar_client: "apple" }]);
	});

	test("opening a notification is recorded once, with what kind it was", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
		await createSemester(t);
		await admin.as.mutation(api.approvals.approveSignups, { signupIds: [signupId] });
		const [approval] = await student.as.query(api.inbox.list, {});

		await student.as.mutation(api.inbox.markRead, { notificationId: approval._id });
		await student.as.mutation(api.inbox.markRead, { notificationId: approval._id });

		expect((await recorded(t)).filter(({ event }) => event === "notification_opened")).toEqual([
			{ event: "notification_opened", distinct_id: student.userId, properties: { kind: "signupApproved" } },
		]);
	});

	test("an event manager creating an event is recorded with its number of spots", async () => {
		const { t, admin } = await setup();

		const eventId = await admin.as.mutation(api.events.createEvent, {
			title: "Career Fair",
			location: "Gym",
			date: "2026-04-01",
			startTime: "09:00",
			endTime: "12:00",
			spotsTotal: 5,
		});

		expect(await recorded(t)).toEqual([
			{ event: "event_created", distinct_id: admin.userId, properties: { event_id: eventId, spots_total: 5 } },
		]);
	});

	test("approving signups is recorded with how many were approved and skipped", async () => {
		const { t, admin, student } = await setup();
		const other = await signIn(t, { name: "Sam Park", role: "STUDENT", classSchedule: [] });
		const eventId = await createEvent(t, admin.userId, { spotsTotal: 5, spotsAvailable: 5 });
		await createSemester(t);

		const signupIds = [
			await createSignup(t, { eventId, student, status: "PENDING" }),
			await createSignup(t, { eventId, student: other, status: "PENDING" }),
			await createSignup(t, { eventId, student: other, status: "SCHEDULED" }),
		];

		await admin.as.mutation(api.approvals.approveSignups, { signupIds });

		expect((await recorded(t)).filter(({ event }) => event === "signups_approved")).toEqual([
			{ event: "signups_approved", distinct_id: admin.userId, properties: { approved_count: 2, skipped_count: 1 } },
		]);
	});
});
