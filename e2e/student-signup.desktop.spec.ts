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

	await expect(upcomingEvent(page, title).getByTestId(testIds.signupStatus)).toHaveText(
		"Pending approval",
	);

	if (test.info().project.name === "phone") await expectMobileBasics(page);
});

test("an event link closes with Back and a whole-event request can be undone", async ({
	signIn,
}) => {
	const manager = await signIn("eventManager");
	const title = "Welcome " + randomUUID().slice(0, 8);

	const id = await seedEvent(manager.email, {
		title,
		description: "Meet in the lobby. ".repeat(80),
	});

	const { page } = await signIn("student");
	await page.goto(`/student/events?event=${id}`);
	const dialog = page.getByRole("dialog", { name: title });
	await expect(dialog).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL("/student/events");
	await expect(dialog).toBeHidden();
	await upcomingEvent(page, title).click();
	const signup = dialog.getByRole("button", { name: "Sign Up for Event" });
	await expect(signup).toBeInViewport({ ratio: 1 });

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await signup.click();
	const undo = page.getByRole("button", { name: "Undo" });
	await expect(undo).toBeVisible();

	if (test.info().project.name === "phone") {
		const tabs = page.getByRole("navigation", { name: "Main" });
		const top = await tabs.evaluate((element) => element.getBoundingClientRect().top);

		await expect
			.poll(() => undo.evaluate((element) => element.getBoundingClientRect().bottom))
			.toBeLessThanOrEqual(top);
	}

	await undo.click();
	await expect(page.getByText("Signup cancelled", { exact: true })).toBeVisible();
	await expect(upcomingEvent(page, title).getByTestId(testIds.signupStatus)).toHaveCount(
		0,
	);
});
