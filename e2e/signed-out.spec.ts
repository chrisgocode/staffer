import { expect, expectMobileBasics, test } from "./fixtures";

test("a signed-out visitor to a student page is sent to sign-in", async ({
	page,
}) => {
	await page.goto("/student");

	await expect(page).toHaveURL("/");
	await expect(
		page.getByRole("button", { name: "Sign in with Google" }),
	).toBeVisible();
});

test("a signed-out visitor to an admin page is sent to sign-in", async ({
	page,
}) => {
	await page.goto("/admin");

	await expect(page).toHaveURL("/");
	await expect(
		page.getByRole("button", { name: "Sign in with Google" }),
	).toBeVisible();
});

test("the sign-in page meets the mobile basics", async ({ page }) => {
	await page.goto("/");
	await expect(
		page.getByRole("button", { name: "Sign in with Google" }),
	).toBeVisible();

	await expectMobileBasics(page);
});

test("the access denied page meets the mobile basics", async ({ page }) => {
	await page.goto("/unauthorized");
	await expect(
		page.getByRole("button", { name: "Sign out and try again" }),
	).toBeVisible();

	await expectMobileBasics(page);
});
