import { randomUUID } from "node:crypto";
import { seedEvent } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a student without a class schedule is asked to add one, and can go back to all events", async ({
	signIn,
}) => {
	const manager = await signIn("eventManager");
	const title = `Study Hall ${randomUUID().slice(0, 8)}`;
	await seedEvent(manager.email, { title });

	const { page } = await signIn("student");
	await page.goto("/student/events");
	await page.getByRole("button", { name: "Fits my schedule" }).click();
	const panel = page.getByRole("region", { name: "Add your class schedule to see what fits" });
	await expect(panel.getByRole("link", { name: "Add class schedule" })).toHaveAttribute("href", "/student/settings#schedule");

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await panel.getByRole("button", { name: "Show all events" }).click();
	await expect(panel).toBeHidden();
	await expect(page.getByRole("button", { name: "Fits my schedule" })).toHaveAttribute("aria-pressed", "false");
	await expect(page.getByText(title).first()).toBeVisible();
});
