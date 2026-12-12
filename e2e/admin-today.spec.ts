import { randomUUID } from "node:crypto";
import { testIds } from "../lib/test-ids";
import { seedEvent } from "./convex";
import { signUpForEvent, upcomingEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin approves one signup and rejects another from Today, and Undo keeps a rejected row", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const title = `Open House ${randomUUID().slice(0, 8)}`;
	await seedEvent(admin.email, { title, spotsTotal: 3 });

	const approved = await signIn("student");
	const rejected = await signIn("student");
	await signUpForEvent(approved.page, title);
	await signUpForEvent(rejected.page, title);

	const { page } = admin;
	await page.goto("/admin");

	const queue = page.getByRole("region", { name: title });
	await expect(queue.getByRole("listitem")).toHaveCount(2);
	await expect(queue.getByText("0/3 → 1/3")).toHaveCount(2);

	await expectMobileBasics(page);

	await queue.getByRole("button", { name: `Approve ${approved.name}` }).click();
	await expect(queue.getByRole("listitem")).toHaveCount(1);
	await expect(queue.getByText("1/3 → 2/3")).toBeVisible();

	await queue.getByRole("button", { name: `Reject ${rejected.name}` }).click();
	await expect(queue).toBeHidden();
	await page
		.getByRole("listitem")
		.filter({ hasText: `Rejected ${rejected.name}` })
		.getByRole("button", { name: "Undo" })
		.tap();
	await expect(queue.getByRole("button", { name: `Reject ${rejected.name}` })).toBeVisible();

	await page.reload();
	await expect(queue.getByRole("listitem")).toHaveCount(1);

	await expect(
		upcomingEvent(approved.page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Scheduled");
	await expect(
		upcomingEvent(rejected.page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Pending approval");
});
