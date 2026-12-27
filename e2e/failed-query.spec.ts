import { revokeAccessGrant } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";
import { breakableQueries } from "./flows";

test("a student whose next shift fails to load keeps the rest of Home and can try again", async ({
	signIn,
}) => {
	const { page } = await signIn("student");
	const queries = await breakableQueries(page);

	queries.fail("upcomingWork:getMyUpcomingWork");
	await page.goto("/student");

	const problem = page.getByRole("alert").filter({ hasText: "Couldn't load your next shift" });

	await expect(problem).toBeVisible();
	await expect(page.getByRole("heading", { name: "Needs staff" })).toBeVisible();
	await expectMobileBasics(page);

	queries.recover();
	await problem.getByRole("button", { name: "Try again" }).click();

	await expect(page.getByRole("heading", { name: "Nothing scheduled" })).toBeVisible();
	await expect(problem).toBeHidden();
});

test("an admin whose badge counts fail to load keeps Today and the tabs", async ({ signIn }) => {
	const { page } = await signIn("admin");
	const queries = await breakableQueries(page);

	queries.fail("inbox:unreadCount", "signups:getPendingSignupCount");
	await page.goto("/admin");

	await expect(page.getByRole("heading", { name: "Approvals" })).toBeVisible();
	await expect(
		page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "People" }),
	).toBeVisible();
	await expect(page.getByRole("alert").filter({ hasText: "Couldn't load" })).toBeHidden();
});

test("an admin can move to another tab when People fails to load", async ({ signIn }) => {
	const { page } = await signIn("admin");
	const queries = await breakableQueries(page);

	queries.fail("access:listAccessGrants");
	await page.goto("/admin/people");
	await expect(
		page.getByRole("alert").filter({ hasText: "Couldn't load this page" }),
	).toBeVisible();

	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Today" })
		.click();
	await expect(page.getByRole("heading", { name: "Approvals" })).toBeVisible();
});

test("a student who loses access while on Schedule is sent to the access page on reload", async ({
	signIn,
}) => {
	const { page, email } = await signIn("student");

	await page.goto("/student/schedule");
	await expect(page.getByRole("button", { name: "Ask for coverage" })).toBeVisible();

	await revokeAccessGrant(email);
	await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();

	await page.getByRole("button", { name: "Reload" }).click();
	await expect(page.getByRole("heading", { name: "Your access has been removed." })).toBeVisible();
});
