import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setNewYorkTime } from "./support/clock";
import { type Backend, createSemester, createEvent, createSignup, newBackend, rejectionOf, signIn } from "./support/convex";

beforeEach(() => {
	setNewYorkTime("2026-03-01 12:00 New York");
});

afterEach(() => {
	setSystemTime();
	delete process.env.VAPID_PUBLIC_KEY;
});

const iphone = {
	endpoint: "https://web.push.apple.com/QGuQyavXutnMH6ZPf6xRrb",
	keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
};

async function queuedPushes(t: Backend) {
	const scheduled = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());

	return scheduled.map(({ name, scheduledTime, args }) => ({ name, seconds: Math.round((scheduledTime - Date.now()) / 1000), args: args.slice(0, 1) }));
}

async function setup() {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await signIn(t, { name: "Jordan Lee", role: "STUDENT", classSchedule: [] });
	const eventId = await createEvent(t, admin.userId, { title: "Open House", date: "2026-03-10", spotsTotal: 5, spotsAvailable: 5 });

	return { t, admin, student, eventId };
}

async function onlyNotification(t: Backend) {
	const [notification] = await t.run(async (ctx) => await ctx.db.query("notifications").collect());

	return notification;
}

test("the public key comes from the deployment, and is missing until it is set", async () => {
	const { student } = await setup();

	expect(await student.as.query(api.push.publicKey, {})).toBeNull();
	process.env.VAPID_PUBLIC_KEY = "BPublicKey";
	expect(await student.as.query(api.push.publicKey, {})).toBe("BPublicKey");
});

test("a device is saved once, follows whoever last signed in on it, and can be removed", async () => {
	const { t, admin, student } = await setup();
	const owners = async () => await t.run(async (ctx) => (await ctx.db.query("pushSubscriptions").collect()).map((device) => device.userId));

	await student.as.mutation(api.push.subscribe, iphone);
	await student.as.mutation(api.push.subscribe, iphone);
	expect(await owners()).toEqual([student.userId]);

	await admin.as.mutation(api.push.subscribe, iphone);
	expect(await owners()).toEqual([admin.userId]);

	await student.as.mutation(api.push.unsubscribe, { endpoint: iphone.endpoint });
	expect(await owners()).toEqual([admin.userId]);
	await admin.as.mutation(api.push.unsubscribe, { endpoint: iphone.endpoint });
	expect(await owners()).toEqual([]);
	expect(await rejectionOf(t.mutation(api.push.subscribe, iphone))).toBe("Active access required");
});

test("a notification queues a push after the undo window, only for people with a device", async () => {
	const { t, admin, student, eventId } = await setup();
	const other = await signIn(t, { name: "Sam Park", role: "STUDENT", classSchedule: [] });
	await student.as.mutation(api.push.subscribe, iphone);

	const signupIds = [
		await createSignup(t, { eventId, student, status: "PENDING" }),
		await createSignup(t, { eventId, student: other, status: "PENDING" }),
	];

	await createSemester(t);
	await admin.as.mutation(api.approvals.approveSignups, { signupIds });

	const notifications = await t.run(async (ctx) => await ctx.db.query("notifications").collect());
	const mine = notifications.find((item) => item.userId === student.userId);

	expect((await queuedPushes(t)).filter(({ name }) => name === "pushNode:deliver")).toEqual([{
		name: "pushNode:deliver",
		seconds: 15,
		args: [{ notificationId: mine?._id, createdAt: mine?.createdAt }],
	}]);
});

test("a push carries the inbox message and is dropped once the notification is read, replaced or taken back", async () => {
	const { t, admin, student, eventId } = await setup();
	await student.as.mutation(api.push.subscribe, iphone);
	const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
	await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
	const notification = await onlyNotification(t);
	const due = (createdAt: number, notificationId: Id<"notifications"> = notification._id) => t.query(internal.push.due, { notificationId, createdAt });

	expect(await due(notification.createdAt)).toEqual({
		message: { title: "Signup approved", body: "Open House on Tue, Mar 10", url: `/student/events?event=${eventId}`, tag: `signupApproved:${signupId}` },
		devices: [{ endpoint: iphone.endpoint, ...iphone.keys }],
	});
	expect(await due(notification.createdAt - 1)).toBeNull();

	await student.as.mutation(api.inbox.markRead, { notificationId: notification._id });
	expect(await due(notification.createdAt)).toBeNull();

	await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: false });
	expect(await due(notification.createdAt)).toBeNull();
});

test.each(["edit", "cancel", "remove", "delete signup", "delete event"])("a signup approval is retracted on %s", async (change) => {
	const { t, admin, student, eventId } = await setup();
	await student.as.mutation(api.push.subscribe, iphone);
	const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
	await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
	const { _id: notificationId, createdAt } = await onlyNotification(t);

	switch (change) {
		case "edit":
			await student.as.mutation(api.signups.editSignupEvent, { signupId, timeslots: [{ startTime: "11:00", endTime: "12:00" }] });
			break;
		case "cancel":
			await student.as.mutation(api.signups.cancelSignup, { signupId });
			break;
		case "remove":
			await admin.as.mutation(api.events.removeStudentFromEvent, { eventId, studentId: student.userId });
			break;
		case "delete signup":
			await admin.as.mutation(api.signups.deleteSignup, { signupId });
			break;
		case "delete event":
			await admin.as.mutation(api.events.deleteEvent, { eventId });
			break;
	}

	expect(await t.query(internal.push.due, { notificationId, createdAt })).toBeNull();
	expect((await student.as.query(api.inbox.list, {})).map((item) => item.title)).not.toContain("Signup approved");
});

test("a newly added device gets one confirmation, and opening the app again sends nothing", async () => {
	const { t, admin, student } = await setup();
	const confirmation = { name: "pushNode:confirm", seconds: 0, args: [{ endpoint: iphone.endpoint, ...iphone.keys }] };

	await student.as.mutation(api.push.subscribe, iphone);
	await student.as.mutation(api.push.subscribe, iphone);
	expect(await queuedPushes(t)).toEqual([confirmation]);

	await admin.as.mutation(api.push.subscribe, iphone);
	expect(await queuedPushes(t)).toEqual([confirmation, confirmation]);
});

test("revoking access stops an unread notification before push delivery", async () => {
	const { t, admin, student, eventId } = await setup();
	await student.as.mutation(api.push.subscribe, iphone);
	const signupId = await createSignup(t, { eventId, student, status: "PENDING" });
	await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
	const { _id: notificationId, createdAt } = await onlyNotification(t);

	await admin.as.mutation(api.access.revokeAccess, { email: student.email });

	expect(await t.query(internal.push.due, { notificationId, createdAt })).toBeNull();
});
