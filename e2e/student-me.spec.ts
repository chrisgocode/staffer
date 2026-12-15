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
	await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
	await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();

	const copied = await page.evaluate(() => navigator.clipboard.readText());

	expect(copied).toMatch(/\/calendar\/[^/]+\.ics$/);
	await expect(page.getByRole("link", { name: "Subscribe" })).toHaveAttribute(
		"href",
		copied.replace(/^https?:/, "webcal:"),
	);
});

test("a student makes a new calendar link and sees it confirmed in place", async ({ signIn }) => {
	const { page } = await signIn("student");

	await page.goto("/student/settings#calendar");

	const feed = page.getByRole("region", { name: "Calendar feed" });
	const link = feed.getByText(/\/calendar\/[^/]+\.ics$/);
	const oldLink = await link.textContent();

	await feed.getByText("Calendar privacy and link replacement").click();
	await feed.getByRole("button", { name: "New link" }).click();
	await page.getByRole("button", { name: "Make new link" }).click();

	await expect(feed.getByRole("button", { name: "New link made" })).toBeVisible();
	await expect(feed.getByText("Your old link stopped working. Subscribe again with the link above.")).toBeVisible();
	await expect(link).not.toHaveText(oldLink ?? "");
	await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
	await expectMobileBasics(page);
	await expect(feed.getByRole("button", { name: "New link", exact: true })).toBeVisible();
});

test("a student opens their own class schedule PDF and a signed-out visitor cannot", async ({
	signIn,
	playwright,
	baseURL,
}) => {
	const student = await signIn("student");
	const { page } = student;

	await seedClassSchedule(student.email, [
		{ days: "MoWe", startTime: "10:10 am", endTime: "11:00 am", dates: "9/2 - 12/17" },
	]);
	await page.goto("/student/settings#schedule");

	const view = page.getByRole("link", { name: "View" });

	await expect(view).toHaveAttribute("href", "/api/schedule");

	const own = await page.request.get("/api/schedule");

	expect(own.status()).toBe(200);
	expect(own.headers()["content-type"]).toBe("application/pdf");
	expect(own.headers()["cache-control"]).toBe("private, no-store");
	expect(own.headers()["content-disposition"]).toBe("inline; filename*=UTF-8''class-schedule.pdf");
	expect(await own.text()).toBe("%PDF-1.4");

	const signedOut = await playwright.request.newContext({ baseURL });

	expect((await signedOut.get("/api/schedule")).status()).toBe(404);
	await signedOut.dispose();
});
