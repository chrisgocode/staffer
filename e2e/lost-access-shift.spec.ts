import { revokeAccessGrant, seedSemester, seedStaffSchedule } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";
import { openOwnSchedule } from "./flows";

test("an admin deletes the shift of a student who lost access and publishes", async ({ signIn }) => {
	const admin = await signIn("admin");
	const student = await signIn("student");
	const semester = await seedSemester(admin.email);
	await seedStaffSchedule(admin.email, {
		shifts: [{ staffEmail: student.email, dayOfWeek: 0, startTime: "09:00", endTime: "11:00" }],
	});
	await revokeAccessGrant(student.email);
	const { page } = admin;

	await openOwnSchedule(page, semester);

	const card = page.getByRole("region", { name: student.name });
	await expect(card.getByText(`${student.name} no longer has student access.`)).toBeVisible();
	await expectMobileBasics(page);

	await card.getByRole("button", { name: /Mon\s*9:00 AM – 11:00 AM/ }).click();

	const sheet = page.getByRole("dialog", { name: `${student.name}'s shift` });
	await expect(sheet.getByRole("button", { name: "Save shift" })).toBeDisabled();
	await sheet.getByRole("button", { name: "Delete shift" }).click();
	await expect(card).toBeHidden();

	await page.getByRole("button", { name: "Publish" }).click();
	await expect(page.getByText("Schedule published", { exact: true })).toBeVisible();
});
