import { seedSemester } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";
import { openOwnSchedule } from "./flows";

test("tapping a zero-staff cell opens Day lanes at that day and time", async ({ signIn }) => {
	const admin = await signIn("admin");
	await signIn("student");
	const semester = await seedSemester(admin.email);
	const { page } = admin;

	await openOwnSchedule(page, semester);
	await page.getByRole("button", { name: "Coverage", exact: true }).click();

	const gap = page.getByRole("button", { name: "Fri 6:00 PM, 0 scheduled", exact: true });

	await expect(gap).toBeVisible();
	await expectMobileBasics(page);

	await gap.click();

	await expect(page.getByRole("button", { name: "Day", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(page.getByRole("button", { name: "Fri", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(page.getByText("No one is scheduled Fri at 6:00 PM")).toBeVisible();
	await expect(page.getByText("6 PM", { exact: true })).toBeInViewport();
});
