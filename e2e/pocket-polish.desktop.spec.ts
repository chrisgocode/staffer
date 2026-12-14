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

test("a past event link shows details without offering signup", async ({ signIn }) => {
	const admin = await signIn("admin");
	const id = await seedEvent(admin.email, { title: "Winter Welcome", daysFromToday: -3 });
	const { page } = await signIn("student");
	await page.goto("/student/events?event=" + id);
	const dialog = page.getByRole("dialog", { name: "Winter Welcome" });
	await expect(dialog.getByText("This event has ended.")).toBeVisible();
	await expect(dialog.getByText(/spots available/)).toBeHidden();

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await dialog.getByRole("button", { name: "Browse events" }).click();
	await expect(dialog).toBeHidden();
});
