import { randomUUID } from "node:crypto";
import { test, expect, expectMobileBasics } from "./fixtures";
import { seedEvent } from "./convex";
import { signUpForEvent } from "./flows";

test("a request stays on Home while filtering open work to this week", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const title = "Workshop " + randomUUID().slice(0, 8);
	const open = "Orientation " + randomUUID().slice(0, 8);
	await seedEvent(admin.email, { title, daysFromToday: 0 });
	await seedEvent(admin.email, { title: open, daysFromToday: 10 });
	const { page } = await signIn("student");
	await signUpForEvent(page, title);
	await page.goto("/student");
	const tracker = page.getByRole("link", { name: new RegExp(title) });
	await expect(tracker).not.toContainText("Requested");
	await expect(tracker).toContainText("Pending approval");
	const opportunity = page.getByRole("link", { name: new RegExp(open) });
	await expect(opportunity).toBeVisible();
	await page.getByRole("button", { name: "This week" }).click();
	await expect(opportunity).toBeHidden();
	await expect(tracker).toBeVisible();

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await tracker.click();
	await expect(page.getByRole("dialog", { name: title })).toBeVisible();
});
