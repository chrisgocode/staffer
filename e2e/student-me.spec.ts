import { seedClassSchedule } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a student sees their parsed classes and copies the calendar feed URL", async ({
	signIn,
}) => {
	const student = await signIn("student");
	const { page } = student;

	await seedClassSchedule(student.email, [
		{ days: "MoWe", startTime: "10:10 am", endTime: "11:00 am", dates: "9/2 - 12/17" },
		{ days: "TuTh", startTime: "2:00 pm", endTime: "3:15 pm", dates: "9/2 - 12/17" },
	]);

	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto("/student/settings");

	const classes = page.getByRole("list", { name: "Classes" });

	await expect(classes.getByRole("listitem")).toHaveText([
		/Mon, Wed.*10:10 AM – 11:00 AM/,
		/Tue, Thu.*2:00 PM – 3:15 PM/,
	]);

	await expectMobileBasics(page);

	await page.getByRole("button", { name: /^Tue/ }).click();
	await page.getByRole("button", { name: "Add block" }).click();
	await expect(page.getByText("Unsaved changes to Tuesday")).toBeVisible();
	await expectMobileBasics(page);

	await page.getByRole("button", { name: "Copy link" }).click();
	await expect(page.getByText("Calendar URL copied")).toBeVisible();

	const copied = await page.evaluate(() => navigator.clipboard.readText());

	expect(copied).toMatch(/\/calendar\/[^/]+\.ics$/);
	await expect(page.getByRole("link", { name: "Subscribe" })).toHaveAttribute(
		"href",
		copied.replace(/^https?:/, "webcal:"),
	);
});
