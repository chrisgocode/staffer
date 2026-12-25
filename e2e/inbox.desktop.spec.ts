import { randomUUID } from "node:crypto";
import { seedEvent } from "./convex";
import { signUpForEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an approved signup reaches the student's inbox and opens the event", async ({ signIn }) => {
	const [admin, { page }] = await Promise.all([signIn("admin"), signIn("student")]);
	const title = `Alumni Breakfast ${randomUUID().slice(0, 8)}`;
	await seedEvent(admin.email, { title });

	await signUpForEvent(page, title);
	await admin.page.goto("/admin");
	await admin.page.getByRole("region", { name: title }).getByRole("button", { name: /^Approve/ }).first().click();
	await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
	const item = page.getByRole("button", { name: new RegExp(`Signup approved.*${title}`) });
	await expect(item).toBeVisible();

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await item.click();
	const dialog = page.getByRole("dialog", { name: title });
	await expect(dialog).toBeVisible();
	await dialog.getByRole("button", { name: "Close" }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
});
