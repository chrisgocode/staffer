import { seedSemester } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";
import { openOwnSchedule } from "./flows";

test("an admin adds a shift for a student from the People view and sees it in the draft bar", async ({
	signIn,
}) => {
	const [admin, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(admin.email);
	const { page } = admin;

	await openOwnSchedule(page, semester);

	const search = page.getByRole("searchbox", { name: "Search staff" });
	await search.fill("nobody matches");
	await expect(page.getByRole("status").filter({ hasText: "No matching staff" })).toBeVisible();
	await search.fill("Studnt");
	await expect(page.getByRole("region", { name: staff.name })).toBeVisible();
	await search.clear();
	const card = page.getByRole("region", { name: staff.name });
	await expect(card.getByText("0 h")).toBeVisible();

	await expectMobileBasics(page);

	await card.getByRole("button", { name: `Add a shift for ${staff.name}` }).click();

	const sheet = page.getByRole("dialog", { name: `New shift for ${staff.name}` });
	await sheet.getByLabel("Day").selectOption("Wednesday");
	await sheet.getByLabel("Start").selectOption("13:00");
	await sheet.getByLabel("End").selectOption("12:00");
	await expect(sheet.getByText("End must be after the start")).toBeVisible();
	await expect(sheet.getByRole("button", { name: "Add shift" })).toBeDisabled();

	await sheet.getByLabel("End").selectOption("15:30");

	await expectMobileBasics(page);

	await sheet.getByRole("button", { name: "Add shift" }).click();
	await expect(sheet).toBeHidden();

	await expect(card.getByText("2.5 h", { exact: true })).toBeVisible();
	await expect(card.getByRole("button", { name: /Wed\s*1:00 PM – 3:30 PM/ })).toBeVisible();
	await expect(page.getByText("1 unpublished change")).toBeVisible();
});
