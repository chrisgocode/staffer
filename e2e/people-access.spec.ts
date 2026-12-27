import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin changes a student's event access and role, then undoes a revoke", async ({
	signIn,
}) => {
	const [admin, student] = await Promise.all([signIn("admin"), signIn("student")]);
	const { page } = admin;
	await page.goto("/admin/people");

	const search = page.getByRole("searchbox", { name: "Search people by name or email" });
	await search.fill(student.email);

	const row = page.getByRole("listitem").filter({ hasText: student.email });
	const managesEvents = row.getByRole("checkbox", { name: /^Manage events for/ });

	await expect(managesEvents).not.toBeChecked();
	await managesEvents.click();
	await expect(managesEvents).toBeChecked();
	await expect(managesEvents).toBeEnabled();

	await row.getByRole("combobox", { name: `Role for ${student.email}` }).click();
	await page.getByRole("option", { name: "Administrator" }).click();
	await page.getByRole("button", { name: "Change role" }).click();

	const administrator = page
		.getByRole("list", { name: "Administrators" })
		.getByRole("listitem")
		.filter({ hasText: student.email });

	await expect(administrator.getByText("Administrators already manage events")).toBeVisible();
	await expectMobileBasics(page);

	await administrator.getByRole("button", { name: "Revoke" }).click();
	await page.getByRole("button", { name: "Revoke access" }).click();
	await expect(page.getByText("Access revoked")).toBeVisible();
	await expect(page.getByText(`No people match “${student.email}”.`)).toBeVisible();

	await page.getByRole("button", { name: "Undo" }).click();
	await expect(administrator).toBeVisible();
});
