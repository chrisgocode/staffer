import { randomUUID } from "node:crypto";
import { test, expect, expectMobileBasics } from "./fixtures";
import { seedEvent } from "./convex";

test("keyboard users can skip navigation and recover from a deleted event link", async ({ signIn }) => {
	const { page } = await signIn("student");
	await page.goto("/student/events?event=removed");
	const notice = page.getByRole("dialog", { name: "Event unavailable" });
	await expect(notice).toBeVisible();
	await notice.getByRole("button", { name: "Browse events" }).click();
	await expect(notice).toBeHidden();
	await expect(page).toHaveURL(/\/student\/events$/);
	await page.reload();
	await expect(page.getByRole("button", { name: "Fits my schedule" })).toBeVisible();
	await page.keyboard.press("Tab");
	await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("main")).toBeFocused();
});

test("a past event opens from its link and from an earlier calendar week", async ({ signIn }) => {
	const admin = await signIn("admin");
	const title = `Winter Welcome ${randomUUID().slice(0, 8)}`;
	const id = await seedEvent(admin.email, { title, daysFromToday: -35 });
	const { page } = await signIn("student");
	await page.goto("/student/events?event=" + id);
	const dialog = page.getByRole("dialog", { name: title });
	await expect(dialog.getByText("This event has ended.")).toBeVisible();
	await expect(dialog.getByText(/spots available/)).toBeHidden();

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await dialog.getByRole("button", { name: "Browse events" }).click();
	await expect(dialog).toBeHidden();

	if (test.info().project.name === "phone") await page.getByRole("button", { name: "Calendar", exact: true }).click();
	await page.getByRole("tab", { name: "Week" }).click();
	await page.getByRole("button", { name: "Previous week" }).click({ clickCount: 5 });
	await page.getByRole("region", { name: "Weekly events calendar" }).getByRole("button", { name: title }).click();
	await expect(dialog).toBeVisible();
	await page.goBack();
	await expect(dialog).toBeHidden();
});
