import { purgeAccount } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin pastes three emails and sees them listed", async ({ signIn }) => {
	const admin = await signIn("admin");
	const { page } = admin;
	const tag = admin.email.slice(10, 18);

	const emails = ["ana", "ben", "cy"].map((name) => `e2e-${name}-${tag}@example.com`);

	try {
		await page.goto("/admin/people");
		await page.getByRole("button", { name: "Add people" }).click();
		await page.getByLabel("Emails").fill(`${emails[0]}, ${emails[1]}\n${emails[2]}, nope`);

		await expect(page.getByText("3 emails to add")).toBeVisible();
		await expect(page.getByText("Not an email: nope")).toBeVisible();
		await expectMobileBasics(page);

		await page.getByRole("button", { name: "Grant access to 3" }).click();
		await expect(page.getByText("Granted access to 3 people")).toBeVisible();

		const list = page.getByRole("list", { name: "Students" });

		await Promise.all(emails.map((email) => expect(list.getByText(email)).toBeVisible()));

		await expect(
			list.getByRole("listitem").filter({ hasText: emails[0] }).getByText("Available after their first sign-in"),
		).toBeVisible();
		await expectMobileBasics(page);
	} finally {
		await Promise.all(emails.map((email) => purgeAccount(email)));
	}
});
