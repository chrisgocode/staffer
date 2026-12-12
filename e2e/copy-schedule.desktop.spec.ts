import { testIds } from "../lib/test-ids";
import { revokeAccessGrant, seedSemester, seedStaffSchedule } from "./convex";
import { expect, test } from "./fixtures";
import { openOwnSchedule } from "./flows";

test.skip(({ isMobile }) => isMobile, "the week grid editor is a desktop layout");

test("an admin copies last semester's schedule and sees what it skips before confirming", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const kept = await signIn("student");
	const gone = await signIn("student");

	const spring = await seedSemester(admin.email, { semester: "Spring 2026" });

	const fall = await seedSemester(admin.email, {
		semester: "Fall 2026",
		startDate: "2026-09-02",
		endDate: "2026-12-17",
	});

	await seedStaffSchedule(admin.email, {
		semester: "Spring 2026",
		shifts: [
			{ staffEmail: kept.email, dayOfWeek: 1, startTime: "10:00", endTime: "12:00" },
			{ staffEmail: gone.email, dayOfWeek: 3, startTime: "14:00", endTime: "16:00" },
		],
	});

	await revokeAccessGrant(gone.email);

	const { page } = admin;
	await openOwnSchedule(page, fall);
	await page.getByRole("button", { name: "Copy from a semester" }).click();

	const sheet = page.getByRole("dialog", { name: "Copy a schedule" });
	await sheet.getByRole("combobox", { name: "Copy from" }).click();
	await page.getByRole("option", { name: spring, exact: true }).click();

	await expect(sheet.getByText("1 shift will be skipped")).toBeVisible();
	await expect(sheet.getByRole("listitem").filter({ hasText: gone.name })).toContainText(
		"No longer an active student",
	);

	await sheet.getByRole("button", { name: "Copy 1 shift" }).click();
	await expect(sheet).toBeHidden();

	await expect(
		page.getByTestId(testIds.scheduleShift).filter({ hasText: kept.name }),
	).toHaveCount(1);
	await expect(page.getByText("1 unpublished change")).toBeVisible();
});
