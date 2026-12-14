import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import { textPdf } from "./support/pdf";
import { type Backend, createEvent, createSemester, createSignup, newBackend, publishSchedule, rejectionOf, signIn } from "./support/convex";

beforeEach(() => {
	setNewYorkTime("2026-03-01 12:00 New York");
});

afterEach(() => {
	setSystemTime();
});

type Person = { as: ReturnType<Backend["withIdentity"]> };

async function inboxOf(person: Person) {
	const items = await person.as.query(api.inbox.list, {});

	return items.map(({ title, body, url, read }) => ({ title, body, url, read }));
}

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const manager = await signIn(t, { name: "Riley Chen", role: "STUDENT", canManageEvents: true });
	const student = await signIn(t, { name: "Jordan Lee", role: "STUDENT", classSchedule: [] });
	const eventId = await createEvent(t, admin.userId, { spotsTotal: 5, spotsAvailable: 5 });

	return { t, admin, manager, student, eventId };
}

describe("signup decisions", () => {
	test("approving tells the student once, and undoing the approval takes it back", async () => {
		const { t, admin, student, eventId } = await setup();
		const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
		const approved = { title: "Signup approved", body: "Open House on Tue, Mar 10", url: `/student/events?event=${eventId}`, read: false };

		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(await inboxOf(student)).toEqual([approved]);
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: false });
		expect(await inboxOf(student)).toEqual([]);
		await createSemester(t);
		await admin.as.mutation(api.approvals.approveSignups, { signupIds: [signupId] });
		await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
		expect(await inboxOf(student)).toEqual([approved]);
	});

	test("a rejected request and a removal from an event both reach the student", async () => {
		const { t, admin, student, eventId } = await setup();
		const laterId = await createEvent(t, admin.userId, { title: "Career Fair", date: "2026-03-12" });
		const pending = await createSignup(t, { eventId, student, status: "PENDING" });
		await createSignup(t, { eventId: laterId, student, status: "SCHEDULED" });

		await admin.as.mutation(api.signups.deleteSignup, { signupId: pending });
		await admin.as.mutation(api.events.removeStudentFromEvent, { eventId: laterId, studentId: student.userId });
		expect(await inboxOf(student)).toEqual([
			{ title: "Removed from an event", body: "Career Fair on Thu, Mar 12", url: `/student/events?event=${laterId}`, read: false },
			{ title: "Signup not approved", body: "Open House on Tue, Mar 10", url: `/student/events?event=${eventId}`, read: false },
		]);
	});
});

describe("event changes", () => {
	test("signed-up students hear when an event moves, and a cancellation replaces the change notice", async () => {
		const { t, admin, student, eventId } = await setup();
		const bystander = await signIn(t, { name: "Sam Park", role: "STUDENT" });
		await createSignup(t, { eventId, student, status: "SCHEDULED" });

		await admin.as.mutation(api.events.updateEvent, { eventId, title: "Spring Open House" });
		expect(await inboxOf(student)).toEqual([]);
		await admin.as.mutation(api.events.updateEvent, { eventId, date: "2026-03-11", location: "Lobby" });
		expect(await inboxOf(student)).toEqual([
			{ title: "Event changed", body: "Spring Open House is now Wed, Mar 11, 10:00 AM – 2:00 PM at Lobby", url: `/student/events?event=${eventId}`, read: false },
		]);
		await admin.as.mutation(api.events.deleteEvent, { eventId });
		expect(await inboxOf(student)).toEqual([
			{ title: "Event cancelled", body: "Spring Open House on Wed, Mar 11", url: "/student/events", read: false },
		]);
		expect(await inboxOf(bystander)).toEqual([]);
	});

	test("event managers hear when a student cancels a confirmed signup, not a pending request", async () => {
		const { t, admin, manager, student, eventId } = await setup();
		const pendingEvent = await createEvent(t, admin.userId, { title: "Career Fair", date: "2026-03-12" });
		const confirmed = await createSignup(t, { eventId, student, status: "SCHEDULED" });
		const pending = await createSignup(t, { eventId: pendingEvent, student, status: "PENDING" });

		await student.as.mutation(api.signups.cancelSignup, { signupId: confirmed });
		await student.as.mutation(api.signups.cancelSignup, { signupId: pending });
		const cancelled = { title: "Signup cancelled", body: "Jordan Lee cancelled Open House on Tue, Mar 10", url: `/admin/event/${eventId}`, read: false };
		expect(await inboxOf(admin)).toEqual([cancelled]);
		expect(await inboxOf(manager)).toEqual([cancelled]);
		expect(await inboxOf(student)).toEqual([]);
	});
});

test("publishing a schedule tells each student who has shifts in it, once while unread", async () => {
	const { t, admin, student } = await setup();
	const unscheduled = await signIn(t, { name: "Sam Park", role: "STUDENT" });
	await createSemester(t);
	const shifts = [{ userId: student.userId, dayOfWeek: 0, startTime: "09:00", endTime: "12:00" }];

	await publishSchedule(admin, { shifts });
	await publishSchedule(admin, { shifts });
	expect(await inboxOf(student)).toEqual([
		{ title: "Schedule published", body: "Your Spring 2026 shifts are ready.", url: "/student/schedule", read: false },
	]);
	expect(await inboxOf(unscheduled)).toEqual([]);
});

test("a class schedule PDF with no classes leaves a note in the inbox", async () => {
	const { t, student } = await setup();

	const storageId = await t.run(async (ctx) =>
		await ctx.storage.store(new Blob([textPdf(["Unofficial transcript"])], { type: "application/pdf" })));

	await student.as.mutation(api.users.uploadSchedule, { storageId, filename: "transcript.pdf" });
	await t.finishAllScheduledFunctions(() => {});
	expect(await inboxOf(student)).toEqual([{
		title: "Class schedule not updated",
		body: "No classes were found in transcript.pdf. Your previous schedule was kept.",
		url: "/student/settings#schedule",
		read: false,
	}]);
});

test("read state is personal, and people can only mark their own notifications", async () => {
	const { t, admin, student, eventId } = await setup();
	const other = await signIn(t, { name: "Sam Park", role: "STUDENT", classSchedule: [] });
	const first = await createSignup(t, { eventId, student, status: "PENDING" });
	const second = await createSignup(t, { eventId, student: other, status: "PENDING" });
	await createSemester(t);
	await admin.as.mutation(api.approvals.approveSignups, { signupIds: [first, second] });
	const [mine] = await student.as.query(api.inbox.list, {});

	expect(await student.as.query(api.inbox.unreadCount, {})).toBe(1);
	expect(await rejectionOf(other.as.mutation(api.inbox.markRead, { notificationId: mine._id }))).toBe("Notification not found");
	await student.as.mutation(api.inbox.markRead, { notificationId: mine._id });
	expect(await student.as.query(api.inbox.unreadCount, {})).toBe(0);
	expect(await other.as.query(api.inbox.unreadCount, {})).toBe(1);
	await other.as.mutation(api.inbox.markAllRead, {});
	expect(await other.as.query(api.inbox.unreadCount, {})).toBe(0);
	expect(await rejectionOf(t.query(api.inbox.list, {}))).toBe("Active access required");
});
