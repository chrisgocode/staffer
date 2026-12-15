import { seedClassSchedule } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a fresh student sees the first-run checklist and the schedule step turns done after an upload", async ({
	signIn,
}) => {
	const student = await signIn("student");
	const { page } = student;

	await page.goto("/student");

	const checklist = page.getByRole("region", { name: "Get ready to be scheduled" });
	const scheduleStep = checklist.getByRole("listitem").filter({ hasText: "Upload your class schedule" });

	await expect(checklist.getByText("0 of 3 done")).toBeVisible();
	await expect(scheduleStep.getByRole("link", { name: "Upload your class schedule" })).toBeVisible();
	await expectMobileBasics(page);

	await seedClassSchedule(student.email, [
		{ days: "MoWe", startTime: "10:10 am", endTime: "11:00 am", dates: "9/2 - 12/17" },
	]);

	await expect(scheduleStep.getByText("Done")).toBeVisible();
	await expect(checklist.getByText("1 of 3 done")).toBeVisible();

	await checklist.getByRole("button", { name: "Skip: Subscribe to your calendar" }).click();
	await expect(
		checklist.getByRole("listitem").filter({ hasText: "Subscribe to your calendar" }).getByText("Skipped"),
	).toBeVisible();

	await checklist.getByRole("link", { name: "Set your schedule preferences" }).click();
	await expect(page).toHaveURL("/student/settings#preferences");
	await expect(page.getByRole("region", { name: "Schedule preferences" })).toBeInViewport();
});
