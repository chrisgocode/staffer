import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import {
	createEvent,
	createSemester,
	newBackend,
	publishSchedule,
	signIn,
	rejectionOf,
} from "./support/convex";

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

	const { token } = await student.as.mutation(
		api.calendar.generateCalendarToken,
		{},
	);

	const fetchFeed = async (feedToken = token) => {
		const response = await t.fetch(`/calendar/${feedToken}.ics`);

		return { response, ics: await response.text() };
	};

	return { t, admin, student, token, fetchFeed };
}

function octets(line: string) {
	return new TextEncoder().encode(line).length;
}

function vevents(ics: string) {
	return [...ics.replaceAll(/\r\n[ \t]/g, "").matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)].map(
		(match) => match[1].split("\r\n"),
	);
}

describe("calendar ICS feed", () => {
	test.each([
		{ weekday: 1, substitute: false },
		{ weekday: 0, substitute: true },
	])("approved coverage moves just one calendar occurrence (substitution $substitute)", async ({ weekday, substitute }) => {
		const { t, admin, student, fetchFeed } = await setup();
		const volunteer = await signIn(t, { name: "Lee Park", role: "STUDENT" });
		const { token } = await volunteer.as.mutation(api.calendar.generateCalendarToken, {});
		const date = "2026-03-03";
		await createSemester(t);
		await publishSchedule(admin, { shifts: [
			{ userId: student.userId, dayOfWeek: weekday, startTime: "14:00", endTime: "17:00" },
		] });

		if (substitute) {
			await t.run((ctx) => ctx.db.insert("holidays", {
				date, name: "Monday schedule", isMonday: false, isSubstitution: true, scrapedAt: 0,
			}));
		}

		const shift = (await student.as.query(api.upcomingWork.getMyUpcomingWork, { days: 7 })).items.find((item) => item.date === date)!;
		const requestId = await student.as.mutation(api.coverage.requestCoverage, { shiftId: shift.shiftId!, date });
		await volunteer.as.mutation(api.coverage.offerCoverage, { requestId });
		await admin.as.mutation(api.coverage.approveCoverage, { requestId, volunteerId: volunteer.userId });

		const owner = vevents((await fetchFeed()).ics);
		expect(owner).toHaveLength(1);
		expect(owner[0].some((line) => line.startsWith("RRULE:"))).toBe(true);

		if (!substitute) expect(owner[0]).toContain("EXDATE;TZID=America/New_York:20260303T140000");

		const cover = vevents((await fetchFeed(token)).ics);
		expect(cover).toHaveLength(1);
		expect(cover[0]).toContain("DTSTART;TZID=America/New_York:20260303T140000");
		expect(cover[0]).toContain("DTEND;TZID=America/New_York:20260303T170000");
		expect(cover[0].some((line) => line.startsWith("RRULE:"))).toBe(false);
	});

	test("serves an empty, uncached calendar for a student with nothing scheduled", async () => {
		const { fetchFeed } = await setup();
		const { response, ics } = await fetchFeed();

		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
		expect(response.headers.get("Cache-Control")).toContain("no-store");
		expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
		expect(ics.endsWith("\r\nEND:VCALENDAR")).toBe(true);
		expect(vevents(ics)).toEqual([]);
	});

	test("rejects malformed feed URLs", async () => {
		const { t } = await setup();
		const response = await t.fetch("/calendar/not-a-feed");
		expect(response.status).toBe(404);
	});

	test("unknown, regenerated, and revoked tokens serve no events", async () => {
		const { t, admin, student, token, fetchFeed } = await setup();
		const eventId = await createEvent(t, admin.userId);

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(vevents((await fetchFeed()).ics)).toHaveLength(1);

		expect(vevents((await fetchFeed("unknown")).ics)).toEqual([]);

		const { token: fresh } = await student.as.mutation(
			api.calendar.generateCalendarToken,
			{},
		);

		expect(vevents((await fetchFeed(token)).ics)).toEqual([]);
		expect(vevents((await fetchFeed(fresh)).ics)).toHaveLength(1);

		await t.run((ctx) =>
			ctx.db
				.query("accessGrants")
				.withIndex("by_user", (q) => q.eq("userId", student.userId))
				.unique()
				.then((grant) =>
					ctx.db.replace("accessGrants", grant!._id, {
						email: grant!.email,
						userId: grant!.userId,
						status: "REVOKED",
						role: grant!.role,
					}),
				),
		);
		expect(vevents((await fetchFeed(fresh)).ics)).toEqual([]);
	});

	test("includes only confirmed event signups, with escaped text", async () => {
		const { t, admin, student, fetchFeed } = await setup();

		const eventId = await t.run((ctx) =>
			ctx.db.insert("events", {
				title: "Tours; Q&A, Day 1",
				description: "Line one\nLine two",
				location: "Room 101, Main Hall",
				date: "2026-03-10",
				startTime: "10:00",
				endTime: "14:00",
				spotsTotal: 2,
				spotsAvailable: 2,
				updatedAt: Date.UTC(2026, 2, 1, 12),
				createdBy: admin.userId,
			}),
		);

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:30" }],
		});

		expect(vevents((await fetchFeed()).ics)).toEqual([]);

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		expect(vevents((await fetchFeed()).ics)).toEqual([
			[
				`UID:${signupId}-10:00@nc-events`,
				"DTSTAMP:20260301T120000Z",
				"DTSTART;TZID=America/New_York:20260310T100000",
				"DTEND;TZID=America/New_York:20260310T113000",
				"SUMMARY:Tours\\; Q&A\\, Day 1",
				"LOCATION:Room 101\\, Main Hall",
				"DESCRIPTION:Line one\\nLine two",
				"STATUS:CONFIRMED",
			],
		]);
	});

	test("a two-slot signup publishes one calendar event per slot", async () => {
		const { t, admin, student, fetchFeed } = await setup();
		const eventId = await createEvent(t, admin.userId);

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [
				{ startTime: "10:00", endTime: "11:00" },
				{ startTime: "12:30", endTime: "13:30" },
			],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		const events = vevents((await fetchFeed()).ics);
		expect(events.map((event) => event.filter((line) => /^(UID|DTSTART|DTEND)/.test(line)))).toEqual([
			[
				`UID:${signupId}-10:00@nc-events`,
				"DTSTART;TZID=America/New_York:20260310T100000",
				"DTEND;TZID=America/New_York:20260310T110000",
			],
			[
				`UID:${signupId}-12:30@nc-events`,
				"DTSTART;TZID=America/New_York:20260310T123000",
				"DTEND;TZID=America/New_York:20260310T133000",
			],
		]);
	});

	test("line breaks in event text cannot inject calendar properties", async () => {
		const { t, admin, student, fetchFeed } = await setup();

		const eventId = await createEvent(t, admin.userId, {
			title: "Tours\rX-INJECTED:1",
		});

		await t.run((ctx) =>
			ctx.db.patch("events", eventId, {
				location: "Hall\r\nY-INJECTED:1",
				description: "a\r\n\r\nb",
			}),
		);

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		const { ics } = await fetchFeed();
		expect(/\r(?!\n)/.test(ics)).toBe(false);
		const [event] = vevents(ics);
		expect(event).toContain("SUMMARY:Tours\\nX-INJECTED:1");
		expect(event).toContain("LOCATION:Hall\\nY-INJECTED:1");
		expect(event).toContain("DESCRIPTION:a\\n\\nb");
	});

	test("folds long lines at 75 octets without splitting characters", async () => {
		const { t, admin, student, fetchFeed } = await setup();
		const description = `${"Bring your student ID. ".repeat(8)}Café olé \u2014 ${"é".repeat(40)}`;
		const eventId = await createEvent(t, admin.userId);
		await t.run((ctx) => ctx.db.patch("events", eventId, { description }));

		const signupId = await student.as.mutation(api.signups.signupForEvent, {
			eventId,
			timeslots: [{ startTime: "10:00", endTime: "11:00" }],
		});

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });

		const { ics } = await fetchFeed();
		expect(Math.max(...ics.split("\r\n").map(octets))).toBeLessThanOrEqual(75);
		expect(ics).not.toContain("\uFFFD");
		const unfolded = ics.replaceAll(/\r\n[ \t]/g, "");
		expect(unfolded).toContain(`\r\nDESCRIPTION:${description}\r\n`);
	});

	test.each([
		{ when: "before the semester", now: "2026-01-05T12:00:00Z", stamp: "20260105T120000Z" },
		{ when: "after its holidays have passed", now: "2026-04-01T12:00:00Z", stamp: "20260401T120000Z" },
	])("publishes weekly shifts, skipping closures and adding Monday substitutions, $when", async ({ now, stamp }) => {
		setSystemTime(new Date(now));
		const { t, admin, student, fetchFeed } = await setup();
		await createSemester(t);
		await t.run(async (ctx) => {
			await Promise.all(
				(
					[
						["2026-02-16", "Presidents' Day", false],
						["2026-02-17", "Substitute Monday Schedule", true],
						["2026-03-11", "Spring Recess", false],
					] as const
				).map(([date, name, isSubstitution]) =>
					ctx.db.insert("holidays", {
						date,
						name,
						isMonday: false,
						isSubstitution,
						scrapedAt: 0,
					}),
				),
			);
		});

		const scheduleId = await publishSchedule(admin, {
				semester: "Spring 2026",
				shifts: [
					{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "11:00" },
				],
			},
		);

		const shiftId = await t.run(async (ctx) =>
			(
				await ctx.db
					.query("staffShifts")
					.withIndex("by_schedule_and_user", (q) =>
						q.eq("scheduleId", scheduleId).eq("userId", student.userId),
					)
					.unique()
			)?._id,
		);

		const [weekly, substitution, ...rest] = vevents((await fetchFeed()).ics);

		expect(rest).toEqual([]);
		expect(weekly).toEqual([
			`UID:${shiftId}@nc-events-shift`,
			`DTSTAMP:${stamp}`,
			"DTSTART;TZID=America/New_York:20260126T090000",
			"DTEND;TZID=America/New_York:20260126T110000",
			"EXDATE;TZID=America/New_York:20260216T090000",
			"RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20260507T035959Z",
			"SUMMARY:Staff Shift - Spring 2026",
			"DESCRIPTION:Weekly staff shift for Spring 2026",
			"STATUS:CONFIRMED",
		]);
		expect(substitution).toEqual([
			`UID:${shiftId}-2026-02-17@nc-events-shift-substitution`,
			`DTSTAMP:${stamp}`,
			"DTSTART;TZID=America/New_York:20260217T090000",
			"DTEND;TZID=America/New_York:20260217T110000",
			"SUMMARY:Staff Shift - Spring 2026 (Monday Schedule)",
			"DESCRIPTION:Monday schedule moved due to Substitute Monday Schedule",
			"STATUS:CONFIRMED",
		]);
	});

	test("ends a winter semester's shifts at midnight New York standard time", async () => {
		const { t, admin, student, fetchFeed } = await setup();
		await createSemester(t, {
			semester: "Fall 2026",
			startDate: "2026-09-02",
			endDate: "2026-12-10",
		});
		await publishSchedule(admin, {
			semester: "Fall 2026",
			shifts: [
				{ userId: student.userId, dayOfWeek: 3, startTime: "09:00", endTime: "11:00" },
			],
		});

		const [shift] = vevents((await fetchFeed()).ics);
		expect(shift).toContain("RRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=20261211T045959Z");
	});

	test("only students can issue themselves a feed", async () => {
		const { admin } = await setup();
		expect(await rejectionOf(
			admin.as.mutation(api.calendar.generateCalendarToken, {}),
		)).toContain("Student access required");
		expect(await admin.as.query(api.calendar.getMyCalendarUrl, {})).toBeNull();
	});
});
