import { randomUUID } from "node:crypto";
import { seedEvent } from "./convex";
import { upcomingEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a student returning to Events sees an event added while they were on another tab", async ({
	signIn,
}) => {
	const manager = await signIn("eventManager");
	const first = `Open House ${randomUUID().slice(0, 8)}`;
	const added = `Welcome Fair ${randomUUID().slice(0, 8)}`;

	await seedEvent(manager.email, { title: first });

	const { page } = await signIn("student");
	const navigation = page.getByRole("navigation", { name: "Main" });

	await navigation.getByRole("link", { name: "Events", exact: true }).click();
	await expect(upcomingEvent(page, first)).toBeVisible();

	await navigation.getByRole("link", { name: "Schedule", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Schedule" })).toBeVisible();
	await seedEvent(manager.email, { title: added });

	await navigation.getByRole("link", { name: "Events", exact: true }).click();
	await expect(upcomingEvent(page, added)).toBeVisible();
	await expect(upcomingEvent(page, first)).toBeVisible();

	await expectMobileBasics(page);
});

test("a student who loses their connection can still open a tab they visited", async ({
	signIn,
}) => {
	test.skip(!process.env.CI, "The dev server does not download tab pages in advance");

	const manager = await signIn("eventManager");
	const title = `Open House ${randomUUID().slice(0, 8)}`;

	await seedEvent(manager.email, { title });

	const { page } = await signIn("student");
	const navigation = page.getByRole("navigation", { name: "Main" });

	await navigation.getByRole("link", { name: "Events", exact: true }).click();
	await expect(upcomingEvent(page, title)).toBeVisible();

	await navigation.getByRole("link", { name: "Schedule", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Schedule" })).toBeVisible();
	await page.context().setOffline(true);

	await navigation.getByRole("link", { name: "Events", exact: true }).click();
	await expect(page).toHaveURL("/student/events");
	await expect(upcomingEvent(page, title)).toBeVisible();
});
