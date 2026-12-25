import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setNewYorkTime } from "./support/clock";
import { type Backend, createEvent, createSemester, createSignup, newBackend, publishSchedule, rejectionOf, signIn, studentWithClasses } from "./support/convex";

beforeEach(() => {
	setNewYorkTime("2026-03-01 12:00 New York");
});

afterEach(() => {
	setSystemTime();
});

type Person = { as: ReturnType<Backend["withIdentity"]>; userId: Id<"users"> };

const TUESDAY = "2026-03-03";

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const jordan = await studentWithClasses(t, "Jordan Lee", []);
	const sam = await studentWithClasses(t, "Sam Park", []);
	await createSemester(t);
	await publishSchedule(admin, { shifts: [{ userId: jordan.userId, dayOfWeek: 1, startTime: "14:00", endTime: "17:00" }] });

	const shiftId = await t.run(async (ctx) => (await ctx.db.query("staffShifts").collect()).at(-1)!._id);

	return { t, admin, jordan, sam, shiftId };
}

async function shiftDates(person: Person) {
	const { items } = await person.as.query(api.upcomingWork.getMyUpcomingWork, { days: 14 });

	return items.filter((item) => !item.eventId).map((item) => item.date);
}

async function inboxOf(person: Person) {
	return (await person.as.query(api.inbox.list, {})).map(({ title, body }) => `${title}: ${body}`);
}

test("a coworker covers one date of a shift once an admin approves their offer", async () => {
	const { admin, jordan, sam, shiftId } = await setup();

	const requestId = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY, note: "Midterm" });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId });
	expect(await inboxOf(admin)).toEqual(["Coverage offered: Sam Park offered to cover Jordan Lee on Tue, Mar 3, 2:00 PM – 5:00 PM"]);
	await admin.as.mutation(api.coverage.approveCoverage, { requestId, volunteerId: sam.userId });

	expect(await shiftDates(jordan)).toEqual(["2026-03-10"]);
	expect(await shiftDates(sam)).toEqual([TUESDAY]);
	expect(await inboxOf(jordan)).toEqual([
		"Coverage approved: Sam Park is covering your shift on Tue, Mar 3, 2:00 PM – 5:00 PM",
		"Schedule published: Your Spring 2026 shifts are ready.",
	]);
	expect(await inboxOf(sam)).toEqual(["Shift added: You're covering Jordan Lee on Tue, Mar 3, 2:00 PM – 5:00 PM"]);
	setNewYorkTime("2026-03-03 09:00 New York");
	expect((await admin.as.query(api.approvals.getTodayTiles, {}))?.roster.map((shift) => shift.name)).toEqual(["Sam Park"]);
});

test("only the shift's student can ask, once, for a future date the shift falls on", async () => {
	const { jordan, sam, shiftId } = await setup();

	expect(await rejectionOf(sam.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY }))).toBe("You can only ask for coverage of your own shift");
	expect(await rejectionOf(jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: "2026-03-04" }))).toBe("That shift doesn't happen on that date");
	expect(await rejectionOf(jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: "2026-02-24" }))).toBe("That shift has already started");
	await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	expect(await rejectionOf(jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY }))).toBe("Coverage is already requested for that shift");
});

test("volunteers must be other active students who are free for the whole shift", async () => {
	const { t, admin, jordan, shiftId } = await setup();
	const inClass = await studentWithClasses(t, "Riley Chen", [{ days: "TuTh", startTime: "3:30 pm", endTime: "4:45 pm" }]);
	const requestId = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });

	expect(await rejectionOf(admin.as.mutation(api.coverage.offerCoverage, { requestId }))).toBe("Student access required");
	expect(await rejectionOf(jordan.as.mutation(api.coverage.offerCoverage, { requestId }))).toBe("You can't cover your own shift");
	expect(await rejectionOf(inClass.as.mutation(api.coverage.offerCoverage, { requestId }))).toBe("That shift overlaps your class");
});

test("a volunteer cannot take two overlapping shifts through coverage", async () => {
	const { t, admin, jordan, sam } = await setup();
	const casey = await studentWithClasses(t, "Casey Diaz", []);
	await publishSchedule(admin, { shifts: [
		{ userId: jordan.userId, dayOfWeek: 1, startTime: "14:00", endTime: "17:00" },
		{ userId: casey.userId, dayOfWeek: 1, startTime: "16:00", endTime: "18:00" },
	] });
	const [firstShift] = (await jordan.as.query(api.upcomingWork.getMyUpcomingWork, { days: 7 })).items;
	const [secondShift] = (await casey.as.query(api.upcomingWork.getMyUpcomingWork, { days: 7 })).items;
	const first = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId: firstShift.shiftId!, date: TUESDAY });
	const second = await casey.as.mutation(api.coverage.requestCoverage, { shiftId: secondShift.shiftId!, date: TUESDAY });

	expect(await rejectionOf(casey.as.mutation(api.coverage.offerCoverage, { requestId: first }))).toBe("That shift overlaps your confirmed work");
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: first });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: second });
	await admin.as.mutation(api.coverage.approveCoverage, { requestId: first, volunteerId: sam.userId });

	expect(await rejectionOf(admin.as.mutation(api.coverage.approveCoverage, { requestId: second, volunteerId: sam.userId }))).toBe("Sam Park is no longer free for that shift");
});

test("approval rechecks the volunteer and the request, so a shift is covered only once", async () => {
	const { t, admin, jordan, sam, shiftId } = await setup();
	const casey = await studentWithClasses(t, "Casey Diaz", []);
	const requestId = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId });
	await casey.as.mutation(api.coverage.offerCoverage, { requestId });
	const eventId = await createEvent(t, admin.userId, { date: TUESDAY, startTime: "16:00", endTime: "18:00" });
	await createSignup(t, { eventId, student: sam, status: "SCHEDULED", timeslots: [{ startTime: "16:00", endTime: "18:00" }] });

	expect(await rejectionOf(admin.as.mutation(api.coverage.approveCoverage, { requestId, volunteerId: sam.userId }))).toBe("Sam Park is no longer free for that shift");
	await admin.as.mutation(api.coverage.approveCoverage, { requestId, volunteerId: casey.userId });
	expect(await rejectionOf(admin.as.mutation(api.coverage.approveCoverage, { requestId, volunteerId: casey.userId }))).toBe("This request is no longer open");
	expect(await inboxOf(sam)).toEqual(["Coverage filled: Casey Diaz is covering Jordan Lee on Tue, Mar 3"]);
});

test("approval and withdrawal honor whichever decision commits first", async () => {
	const { admin, jordan, sam, shiftId } = await setup();
	const first = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	const second = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: "2026-03-10" });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: first });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: second });
	await admin.as.mutation(api.coverage.approveCoverage, { requestId: first, volunteerId: sam.userId });

	expect(await rejectionOf(sam.as.mutation(api.coverage.withdrawOffer, { requestId: first }))).toBe("This request is no longer open");
	expect(await rejectionOf(sam.as.mutation(api.coverage.passOnCoverage, { requestId: first }))).toBe("This request is no longer open");

	await sam.as.mutation(api.coverage.withdrawOffer, { requestId: second });
	expect(await rejectionOf(admin.as.mutation(api.coverage.approveCoverage, { requestId: second, volunteerId: sam.userId }))).toBe("That student hasn't offered to cover this shift");
	expect(await shiftDates(sam)).toEqual([TUESDAY]);
});

test("a withdrawn request tells volunteers, and a republished schedule makes a request stale", async () => {
	const { admin, jordan, sam, shiftId } = await setup();
	const first = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	const second = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: "2026-03-10" });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: first });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: second });

	await jordan.as.mutation(api.coverage.cancelCoverage, { requestId: first });
	expect(await inboxOf(sam)).toEqual(["Coverage withdrawn: Jordan Lee no longer needs coverage on Tue, Mar 3"]);
	await publishSchedule(admin, { shifts: [{ userId: jordan.userId, dayOfWeek: 1, startTime: "15:00", endTime: "17:00" }] });

	expect(await rejectionOf(admin.as.mutation(api.coverage.approveCoverage, { requestId: second, volunteerId: sam.userId }))).toBe("This shift changed after coverage was requested");
	expect((await admin.as.query(api.coverage.listForAdmin, {})).map(({ date, stale, offers }) => ({ date, stale, offers: offers.map((offer) => offer.name) })))
		.toEqual([{ date: "2026-03-10", stale: true, offers: ["Sam Park"] }]);
});

test("students see open requests from others with their own offer marked, and their own requests apart", async () => {
	const { t, jordan, sam, shiftId } = await setup();
	const requestId = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY, note: "Midterm" });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId });

	expect(await sam.as.query(api.coverage.listForStudent, {})).toEqual({
		mine: [],
		open: [{ _id: requestId, shiftId, date: TUESDAY, startTime: "14:00", endTime: "17:00", requester: "Jordan Lee", note: "Midterm", offered: true }],
	});
	expect((await jordan.as.query(api.coverage.listForStudent, {})).mine).toEqual([
		{ _id: requestId, shiftId, date: TUESDAY, startTime: "14:00", endTime: "17:00", status: "OPEN", offers: 1, coveredBy: null, stale: false },
	]);
	await sam.as.mutation(api.coverage.withdrawOffer, { requestId });
	expect((await sam.as.query(api.coverage.listForStudent, {})).open[0].offered).toBe(false);
	expect(await rejectionOf(t.query(api.coverage.listForStudent, {}))).toBe("Active access required");
});

test("a student who passes on a request stops seeing it until they undo", async () => {
	const { t, jordan, sam, shiftId } = await setup();
	const requestId = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId });

	await sam.as.mutation(api.coverage.passOnCoverage, { requestId });
	await sam.as.mutation(api.coverage.passOnCoverage, { requestId });
	expect((await sam.as.query(api.coverage.listForStudent, {})).open).toEqual([]);
	expect((await jordan.as.query(api.coverage.listForStudent, {})).mine[0].offers).toBe(0);

	await sam.as.mutation(api.coverage.undoPassOnCoverage, { requestId });
	expect((await sam.as.query(api.coverage.listForStudent, {})).open.map((request) => request.offered)).toEqual([false]);
	expect(await rejectionOf(jordan.as.mutation(api.coverage.passOnCoverage, { requestId }))).toBe("You can't pass on your own request");
	expect(await t.run(async (ctx) => (await ctx.db.query("coveragePasses").collect()).length)).toBe(0);
});

test("republishing an unchanged shift preserves approved coverage and outstanding offers", async () => {
	const { admin, jordan, sam, shiftId } = await setup();
	const first = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	const second = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: "2026-03-10" });

	await sam.as.mutation(api.coverage.offerCoverage, { requestId: first });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: second });

	await admin.as.mutation(api.coverage.approveCoverage, { requestId: first, volunteerId: sam.userId });
	await publishSchedule(admin, { shifts: [
		{ userId: jordan.userId, dayOfWeek: 1, startTime: "14:00", endTime: "17:00" },
		{ userId: jordan.userId, dayOfWeek: 2, startTime: "09:00", endTime: "10:00" },
	] });

	expect(await shiftDates(sam)).toEqual([TUESDAY]);
	await admin.as.mutation(api.coverage.approveCoverage, { requestId: second, volunteerId: sam.userId });
	expect(await shiftDates(sam)).toEqual([TUESDAY, "2026-03-10"]);
	expect(await shiftDates(jordan)).toEqual(["2026-03-04", "2026-03-11"]);
});

test("an open screen cannot offer or approve coverage once a shift starts", async () => {
	const { t, admin, jordan, sam, shiftId } = await setup();
	const casey = await studentWithClasses(t, "Casey Diaz", []);
	const requestId = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId });
	setNewYorkTime("2026-03-03 14:00 New York");

	expect(await rejectionOf(casey.as.mutation(api.coverage.offerCoverage, { requestId }))).toBe("That shift has already started");
	expect(await rejectionOf(admin.as.mutation(api.coverage.approveCoverage, { requestId, volunteerId: sam.userId }))).toBe("That shift has already started");
	expect(await inboxOf(sam)).toEqual([]);
	expect((await admin.as.query(api.approvals.getTodayTiles, {}))?.roster.map((shift) => shift.name)).toEqual(["Jordan Lee"]);
});

test("a student whose own shift is covered by someone else can cover an overlapping shift that day", async () => {
	const { t, admin, jordan, sam } = await setup();
	const casey = await studentWithClasses(t, "Casey Diaz", []);
	await publishSchedule(admin, { shifts: [
		{ userId: jordan.userId, dayOfWeek: 1, startTime: "14:00", endTime: "17:00" },
		{ userId: casey.userId, dayOfWeek: 1, startTime: "16:00", endTime: "18:00" },
	] });
	const [jordansShift] = (await jordan.as.query(api.upcomingWork.getMyUpcomingWork, { days: 7 })).items;
	const [caseysShift] = (await casey.as.query(api.upcomingWork.getMyUpcomingWork, { days: 7 })).items;
	const jordans = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId: jordansShift.shiftId!, date: TUESDAY });
	const caseys = await casey.as.mutation(api.coverage.requestCoverage, { shiftId: caseysShift.shiftId!, date: TUESDAY });
	await sam.as.mutation(api.coverage.offerCoverage, { requestId: caseys });
	await admin.as.mutation(api.coverage.approveCoverage, { requestId: caseys, volunteerId: sam.userId });

	await casey.as.mutation(api.coverage.offerCoverage, { requestId: jordans });
	await admin.as.mutation(api.coverage.approveCoverage, { requestId: jordans, volunteerId: casey.userId });

	expect(await shiftDates(casey)).toEqual([TUESDAY, "2026-03-10"]);
});

test("the coverage queue says who is still free when many students offer on a full roster", async () => {
	const t = newBackend({ transactionLimits: true });
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const jordan = await studentWithClasses(t, "Jordan Lee", []);
	const casey = await studentWithClasses(t, "Casey Diaz", []);
	const riley = await studentWithClasses(t, "Riley Chen", []);
	const sam = await studentWithClasses(t, "Sam Park", []);
	await createSemester(t);
	const morning = { startTime: "09:00", endTime: "10:00" };
	const afternoon = { startTime: "14:00", endTime: "17:00" };

	const shifts = [
		...Array.from({ length: 800 }, () => ({ userId: jordan.userId, dayOfWeek: 4, ...morning })),
		{ userId: jordan.userId, dayOfWeek: 1, ...afternoon },
		{ userId: casey.userId, dayOfWeek: 1, startTime: "16:00", endTime: "18:00" },
		{ userId: riley.userId, dayOfWeek: 1, startTime: "15:00", endTime: "16:00" },
	];

	await t.run(async (ctx) => {
		const scheduleId = await ctx.db.insert("staffSchedules", { semester: "Spring 2026", createdAt: 0, createdBy: admin.userId, status: "PUBLISHED" });
		await Promise.all(shifts.map((shift) => ctx.db.insert("staffShifts", { scheduleId, ...shift })));
		const tuesdayShifts = await ctx.db.query("staffShifts").withIndex("by_schedule_and_day", (q) => q.eq("scheduleId", scheduleId).eq("dayOfWeek", 1)).collect();
		const [jordans, caseys] = tuesdayShifts;
		await ctx.db.insert("coverageRequests", {
			shiftId: caseys._id, scheduleId, date: TUESDAY, startTime: "16:00", endTime: "18:00",
			requesterId: casey.userId, status: "COVERED", coveredBy: sam.userId, createdAt: 0,
		});

		const dates = [TUESDAY, "2026-03-10", "2026-03-17", "2026-03-24", "2026-03-31", "2026-04-07", "2026-04-14", "2026-04-21", "2026-04-28", "2026-05-05"];

		await Promise.all(dates.map(async (date) => {
			const requestId = await ctx.db.insert("coverageRequests", {
				shiftId: jordans._id, scheduleId, date, ...afternoon, requesterId: jordan.userId, status: "OPEN", createdAt: 0,
			});

			await Promise.all([casey, riley, sam, admin].map(({ userId }) =>
				ctx.db.insert("coverageOffers", { requestId, volunteerId: userId, createdAt: 0 }),
			));
		}));
	});

	const freeByDate = (await admin.as.query(api.coverage.listForAdmin, {})).map(({ date, offers }) => [
		date, ...offers.flatMap((offer) => offer.free ? [offer.name] : []).toSorted(),
	]);

	expect(freeByDate).toEqual([
		[TUESDAY, "Avery Morgan", "Casey Diaz"],
		["2026-03-10", "Avery Morgan", "Sam Park"],
		["2026-03-17", "Avery Morgan", "Sam Park"],
		["2026-03-24", "Avery Morgan", "Sam Park"],
		["2026-03-31", "Avery Morgan", "Sam Park"],
		["2026-04-07", "Avery Morgan", "Sam Park"],
		["2026-04-14", "Avery Morgan", "Sam Park"],
		["2026-04-21", "Avery Morgan", "Sam Park"],
		["2026-04-28", "Avery Morgan", "Sam Park"],
		["2026-05-05", "Avery Morgan", "Sam Park"],
	]);
});

async function approveCover({ admin, from, to, shiftId, date }: { admin: Person; from: Person; to: Person; shiftId: Id<"staffShifts">; date: string }) {
	const requestId = await from.as.mutation(api.coverage.requestCoverage, { shiftId, date });
	await to.as.mutation(api.coverage.offerCoverage, { requestId });
	await admin.as.mutation(api.coverage.approveCoverage, { requestId, volunteerId: to.userId });
}

test("a shift taken for a coworker only counts while its coverage stands and it is still on the published schedule", async () => {
	const { t, admin, jordan, sam, shiftId } = await setup();
	await approveCover({ admin, from: jordan, to: sam, shiftId, date: TUESDAY });
	await t.run(async (ctx) => {
		const { _id, _creationTime, ...approved } = (await ctx.db.query("coverageRequests").first())!;
		await ctx.db.insert("coverageRequests", { ...approved, date: "2026-03-10", status: "CANCELLED" });
	});
	const covered = await createEvent(t, admin.userId, { date: TUESDAY, startTime: "15:00", endTime: "16:00" });
	const cancelled = await createEvent(t, admin.userId, { date: "2026-03-10", startTime: "15:00", endTime: "16:00" });
	const samsOverlaps = async (eventId: Id<"events">) => (await sam.as.query(api.upcomingWork.getMyEventFit, { eventId }))?.overlaps;

	expect(await samsOverlaps(covered)).toEqual([{ source: "work", startTime: "15:00", endTime: "16:00" }]);
	expect(await samsOverlaps(cancelled)).toEqual([]);
	await publishSchedule(admin, { shifts: [{ userId: jordan.userId, dayOfWeek: 2, startTime: "14:00", endTime: "17:00" }] });
	expect(await samsOverlaps(covered)).toEqual([]);
});

test("closures drop own and taken shifts, and a Monday schedule on a Tuesday brings in the Monday ones", async () => {
	const { t, admin, jordan, sam } = await setup();
	await publishSchedule(admin, { shifts: [
		{ userId: jordan.userId, dayOfWeek: 0, startTime: "14:00", endTime: "17:00" },
		{ userId: jordan.userId, dayOfWeek: 1, startTime: "09:00", endTime: "10:00" },
		{ userId: sam.userId, dayOfWeek: 0, startTime: "10:00", endTime: "11:00" },
		{ userId: sam.userId, dayOfWeek: 1, startTime: "12:00", endTime: "13:00" },
	] });
	const jordans = (await jordan.as.query(api.upcomingWork.getMyUpcomingWork, { days: 7 })).items;
	const [monday, tuesday] = jordans.map((item) => item.shiftId!);
	await approveCover({ admin, from: jordan, to: sam, shiftId: monday, date: "2026-03-09" });
	await approveCover({ admin, from: jordan, to: sam, shiftId: tuesday, date: "2026-03-10" });
	await t.run(async (ctx) => {
		await ctx.db.insert("holidays", { date: "2026-03-09", name: "Closed", isMonday: true, scrapedAt: 0 });
		await ctx.db.insert("holidays", { date: "2026-03-10", name: "Monday schedule", isMonday: false, isSubstitution: true, scrapedAt: 0 });
	});
	await approveCover({ admin, from: jordan, to: sam, shiftId: monday, date: "2026-03-10" });
	const closed = await createEvent(t, admin.userId, { date: "2026-03-09", startTime: "08:00", endTime: "18:00" });
	const substituted = await createEvent(t, admin.userId, { date: "2026-03-10", startTime: "08:00", endTime: "18:00" });

	expect((await sam.as.query(api.upcomingWork.getMyEventFit, { eventId: closed }))?.overlaps).toEqual([]);
	expect((await sam.as.query(api.upcomingWork.getMyEventFit, { eventId: substituted }))?.overlaps).toEqual([
		{ source: "work", startTime: "10:00", endTime: "11:00" },
		{ source: "work", startTime: "14:00", endTime: "17:00" },
	]);
	expect((await jordan.as.query(api.upcomingWork.getMyEventFit, { eventId: substituted }))?.overlaps).toEqual([]);
});

test("pending signups and signups for deleted events leave a volunteer free, a confirmed one does not", async () => {
	const { t, admin, jordan, sam, shiftId } = await setup();
	const requestId = await jordan.as.mutation(api.coverage.requestCoverage, { shiftId, date: TUESDAY });
	const during = { date: TUESDAY, startTime: "15:00", endTime: "16:00" };
	const pending = await createEvent(t, admin.userId, during);
	const deleted = await createEvent(t, admin.userId, during);
	const confirmed = await createEvent(t, admin.userId, during);
	await createSignup(t, { eventId: pending, student: sam, status: "PENDING", timeslots: [] });
	await createSignup(t, { eventId: deleted, student: sam, status: "SCHEDULED", timeslots: [] });
	await t.run((ctx) => ctx.db.delete("events", deleted));
	await sam.as.mutation(api.coverage.offerCoverage, { requestId });
	const samsOffer = async () => (await admin.as.query(api.coverage.listForAdmin, {}))[0].offers;

	expect(await samsOffer()).toEqual([{ volunteerId: sam.userId, name: "Sam Park", free: true }]);
	await createSignup(t, { eventId: confirmed, student: sam, status: "SCHEDULED", timeslots: [] });
	expect(await samsOffer()).toEqual([{ volunteerId: sam.userId, name: "Sam Park", free: false }]);
});

test("the fit filter uses each semester's own schedule when open events span two semesters", async () => {
	setNewYorkTime("2026-04-20 12:00 New York");
	const { t, admin, jordan, sam } = await setup();
	await createSemester(t, { semester: "Summer 2026", startDate: "2026-05-19", endDate: "2026-08-10" });
	const afternoon = { startTime: "14:00", endTime: "17:00" };

	const spring = await publishSchedule(admin, { shifts: [
		{ userId: sam.userId, dayOfWeek: 1, ...afternoon },
		{ userId: sam.userId, dayOfWeek: 2, ...afternoon },
	] });

	const summer = await publishSchedule(admin, { semester: "Summer 2026", shifts: [{ userId: jordan.userId, dayOfWeek: 1, ...afternoon }] });
	await t.run(async (ctx) => {
		const shifts = await ctx.db.query("staffShifts").collect();
		const covered = { ...afternoon, status: "COVERED" as const, createdAt: 0 };
		await ctx.db.insert("coverageRequests", {
			...covered, scheduleId: summer, shiftId: shifts.find((shift) => shift.scheduleId === summer)!._id,
			date: "2026-05-26", requesterId: jordan.userId, coveredBy: sam.userId,
		});
		await ctx.db.insert("coverageRequests", {
			...covered, scheduleId: spring, shiftId: shifts.find((shift) => shift.scheduleId === spring && shift.dayOfWeek === 2)!._id,
			date: "2026-06-03", requesterId: sam.userId, coveredBy: jordan.userId,
		});
	});

	const [springTuesday, summerCovered, summerTuesday, summerWednesday] = await Promise.all(
		["2026-04-28", "2026-05-26", "2026-06-02", "2026-06-03"].map((date) => createEvent(t, admin.userId, { date, startTime: "15:00", endTime: "16:00" })),
	);

	expect(await sam.as.query(api.upcomingWork.listMyFits, {})).toEqual({
		ids: [summerTuesday, summerWednesday], unknown: false, blocked: { class: 0, preference: 0, work: 2 },
	});
	expect(await jordan.as.query(api.upcomingWork.listMyFits, {})).toEqual({
		ids: [springTuesday, summerCovered, summerWednesday], unknown: false, blocked: { class: 0, preference: 0, work: 1 },
	});
});
