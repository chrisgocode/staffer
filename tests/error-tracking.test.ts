import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { type Backend, newBackend, signIn } from "./support/convex";
import { fakePostHog } from "./support/posthog";

const postHog = fakePostHog();

async function uploadUnreadableSchedule(t: Backend) {
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
	const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["not a pdf"], { type: "application/pdf" })));

	await student.as.mutation(api.users.uploadSchedule, { storageId, filename: "schedule.pdf" });
	await t.finishAllScheduledFunctions(() => {});

	return student;
}

function exceptions() {
	return postHog.sent.filter(({ event }) => event === "$exception").map(({ event, distinct_id }) => ({ event, distinct_id }));
}

describe("server error tracking", () => {
	test("a schedule PDF that can't be read is reported as an exception for the student who uploaded it", async () => {
		postHog.connect();
		const t = newBackend();

		const student = await uploadUnreadableSchedule(t);

		expect(exceptions()).toEqual([{ event: "$exception", distinct_id: student.userId }]);
	});

	test("a deployment without a PostHog token reports nothing", async () => {
		const t = newBackend();

		await uploadUnreadableSchedule(t);

		expect(postHog.sent).toEqual([]);
	});
});
