import { seedSemester } from "./convex";
import { expect, test } from "./fixtures";
import { openOwnSchedule } from "./flows";

test("a shift added just before leaving the schedule is still in the draft", async ({ signIn }) => {
	const [admin, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(admin.email);
	const { page } = admin;

	await openOwnSchedule(page, semester);

	const card = page.getByRole("region", { name: staff.name });
	await card.getByRole("button", { name: `Add a shift for ${staff.name}` }).click();

	const sheet = page.getByRole("dialog", { name: `New shift for ${staff.name}` });
	await sheet.getByLabel("Day").selectOption("Wednesday");
	await sheet.getByLabel("Start").selectOption("13:00");
	await sheet.getByLabel("End").selectOption("15:30");
	await sheet.getByRole("button", { name: "Add shift" }).click();
	await page.getByRole("link", { name: "Today", exact: true }).click();
	await expect(page).toHaveURL(/\/admin$/);

	await openOwnSchedule(page, semester);
	await expect(page.getByText("1 unpublished change")).toBeVisible();
	await expect(card.getByText("2.5 h", { exact: true })).toBeVisible();
});
