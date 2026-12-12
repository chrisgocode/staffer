import { randomUUID } from "node:crypto";
import { seedEvent } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin opens a past event from the Past segment and sees its numbers first", async ({
	signIn,
}) => {
	const { page, email } = await signIn("admin");
	const title = `Spring Fair ${randomUUID().slice(0, 8)}`;
	await seedEvent(email, { title, daysFromToday: -3, spotsTotal: 4 });

	await page.goto("/admin/events");
	await expect(page.getByRole("tab", { name: "Upcoming", selected: true })).toBeVisible();
	await expect(page.getByRole("link", { name: title, exact: true })).toHaveCount(0);

	await expectMobileBasics(page);

	await page.getByRole("tab", { name: "Past" }).click();
	const row = page.getByRole("listitem").filter({ hasText: title });
	await expect(row.getByText("0 of 4 scheduled")).toBeVisible();

	await expectMobileBasics(page);

	await row.getByRole("link", { name: title, exact: true }).click();
	await expect(page.getByRole("heading", { name: title })).toBeVisible();

	const numbers = page.getByRole("region", { name: "Signup numbers" });
	await expect(numbers.getByRole("definition")).toHaveText(["0", "0", "4"]);
	await expect(page.getByText("Event Statistics")).toHaveCount(0);

	await expectMobileBasics(page);
});
