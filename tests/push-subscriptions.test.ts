import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setNewYorkTime } from "./support/clock";
import { type Backend, createEvent, createSignup, newBackend, rejectionOf, signIn } from "./support/convex";

beforeEach(() => {
	setNewYorkTime("2026-03-01 12:00 New York");
});

afterEach(() => {
	setSystemTime();
});

const iphone = {
	endpoint: "https://web.push.apple.com/QGuQyavXutnMH6ZPf6xRrb",
	keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
};

async function queuedPushes(t: Backend) {
	const scheduled = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());

	return scheduled.flatMap(({ args }): unknown[] => args.slice(0, 1));
}

test("a device subscribes once per endpoint and can unsubscribe", async () => {
	const t = newBackend();
	const student = await signIn(t, { name: "Jordan Lee", role: "STUDENT" });

	await student.as.mutation(api.push.subscribe, iphone);
	await student.as.mutation(api.push.subscribe, iphone);
	expect(await student.as.query(api.push.myDeviceCount, {})).toBe(1);
	await student.as.mutation(api.push.unsubscribe, { endpoint: iphone.endpoint });
	expect(await student.as.query(api.push.myDeviceCount, {})).toBe(0);
	expect(await rejectionOf(t.mutation(api.push.subscribe, iphone))).toBe("Active access required");
});

test("approving a signup queues a Signup approved push only for a student with a subscribed device", async () => {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const subscribed = await signIn(t, { name: "Jordan Lee", role: "STUDENT" });
	const unsubscribed = await signIn(t, { name: "Sam Park", role: "STUDENT" });
	const eventId = await createEvent(t, admin.userId, { title: "Open House", date: "2026-03-10", spotsTotal: 5, spotsAvailable: 5 });
	await subscribed.as.mutation(api.push.subscribe, iphone);

	const signupIds = [
		await createSignup(t, { eventId, student: subscribed, status: "PENDING" }),
		await createSignup(t, { eventId, student: unsubscribed, status: "PENDING" }),
	];

	await admin.as.mutation(api.approvals.approveSignups, { signupIds });

	expect(await queuedPushes(t)).toEqual([{
		userId: subscribed.userId,
		title: "Signup approved",
		body: "Open House on Tue, Mar 10",
		url: `/student/events?event=${eventId}`,
		sentAt: expect.any(Number) as unknown,
	}]);
});

test("approving one request from Today also queues a Signup approved push, but moving it back to pending does not", async () => {
	const t = newBackend();
	const admin = await signIn(t, { name: "Avery Morgan", role: "ADMIN" });
	const student = await signIn(t, { name: "Jordan Lee", role: "STUDENT" });
	const eventId = await createEvent(t, admin.userId, { title: "Open House", date: "2026-03-10", spotsTotal: 5, spotsAvailable: 5 });
	await student.as.mutation(api.push.subscribe, iphone);

	const signupId = await createSignup(t, { eventId, student, status: "PENDING" });

	await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: true });
	await admin.as.mutation(api.signups.confirmSignup, { signupId, confirmed: false });
	expect(await queuedPushes(t)).toEqual([{
		userId: student.userId,
		title: "Signup approved",
		body: "Open House on Tue, Mar 10",
		url: `/student/events?event=${eventId}`,
		sentAt: expect.any(Number) as unknown,
	}]);
});
