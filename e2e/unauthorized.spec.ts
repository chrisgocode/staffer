import { revokeAccessGrant } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a revoked account lands on the access page and can sign out", async ({
	signIn,
}) => {
	const { page, email } = await signIn("student");

	await revokeAccessGrant(email);
	await page.goto("/student");

	await expect(page).toHaveURL("/unauthorized");
	await expect(
		page.getByRole("heading", { name: "Your access has been removed." }),
	).toBeVisible();
	await expect(page.getByText(email)).toBeVisible();

	await expectMobileBasics(page);

	await page
		.getByRole("button", { name: "Sign out and use another account" })
		.click();

	await expect(page).toHaveURL("/");
	await expect(
		page.getByRole("button", { name: "Sign in with Google" }),
	).toBeVisible();
});
