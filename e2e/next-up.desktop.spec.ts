import { dateInNewYork } from "../lib/read-only-schedule";
import { seedSemester, seedStaffSchedule } from "./convex";
import { test, expect, expectMobileBasics } from "./fixtures";

test("a published shift appears on Home with its countdown and calendar feed", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const { page, email } = await signIn("student");
	const today = dateInNewYork();
	await seedSemester(admin.email, {
		startDate: today,
		endDate: dateInNewYork(new Date(Date.now() + 14 * 86400000)),
	});
	await seedStaffSchedule(admin.email, {
		shifts: [0, 1, 2, 3, 4].map((dayOfWeek) => ({
			staffEmail: email,
			dayOfWeek,
			startTime: "14:00",
			endTime: "17:00",
		})),
	});
	await expect(page.getByText("2:00 PM – 5:00 PM")).toBeVisible();
	await expect(page.getByText("2:00 PM – 5:00 PM")).toBeInViewport({ ratio: 1 });
	const setup = page.getByRole("button", { name: /Get ready to be scheduled/ });
	await expect(setup).toHaveAttribute("aria-expanded", "false");
	await setup.click();
	await expect(page.getByRole("link", { name: "Upload your class schedule" })).toBeVisible();
	await setup.click();
	await expect(page.getByText(/^(In \d|Now ·|Tomorrow)/)).toBeVisible();

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await page.getByRole("button", { name: "Sync calendar" }).click();
	await expect(page.getByRole("dialog", { name: "Subscribe to calendar" })).toBeVisible();
	await expect(page.getByRole("link", { name: "Subscribe" })).toHaveAttribute(
		"href",
		/^webcal:\/\//,
	);
	await expect(page.getByRole("button", { name: "Copy calendar URL" })).toBeVisible();

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await page.keyboard.press("Escape");
	await page.getByRole("link", { name: "View shift", exact: true }).click();
	await expect(page).toHaveURL(/schedule\?date=\d{4}-\d{2}-\d{2}$/);

	if (test.info().project.name === "phone") {
		await expect(page.getByRole("button", { name: /Your shift/ })).toBeVisible();
	} else {
		await expect(page.getByRole("region", { name: "Weekly staff schedule" })).toBeVisible();
	}
});
