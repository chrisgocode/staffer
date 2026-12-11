import { randomUUID } from "node:crypto";
import { testIds } from "../lib/test-ids";
import { seedEvent } from "./convex";
import { signUpForEvent, upcomingEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a student signs up for an event and the signup shows as pending", async ({
	signIn,
}) => {
	const manager = await signIn("eventManager");
	const title = `Open House ${randomUUID().slice(0, 8)}`;
	await seedEvent(manager.email, { title });

	const { page } = await signIn("student");

	await signUpForEvent(page, title);

	await expect(
		upcomingEvent(page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Pending approval");

	if (test.info().project.name === "phone") await expectMobileBasics(page);
});
