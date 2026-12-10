import { expect, expectMobileBasics, test } from "./fixtures";

test("a signed-in student reaches the student home", async ({ signIn }) => {
	const { page } = await signIn("student");

	await expect(page).toHaveURL("/student");
	await expect(page.getByRole("link", { name: "Schedule" })).toBeVisible();

	await expectMobileBasics(page);
});

test("a signed-in event manager reaches the event management home", async ({
	signIn,
}) => {
	const { page } = await signIn("eventManager");

	await expect(page).toHaveURL("/admin");
	await expect(
		page.getByRole("button", { name: "Create new event" }),
	).toBeVisible();

	await expectMobileBasics(page);
});

test("a signed-in admin reaches the admin home", async ({ signIn }) => {
	const { page } = await signIn("admin");

	await expect(page).toHaveURL("/admin");
	await expect(
		page.getByRole("button", { name: "Create new event" }),
	).toBeVisible();

	await expectMobileBasics(page);
});
