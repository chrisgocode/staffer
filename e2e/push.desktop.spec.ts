import { expect, test } from "./fixtures";

test("the inbox invites once, and the device switch lives in settings", async ({ signIn }) => {
	const { page } = await signIn("student");

	await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
	await page.reload();
	await page.getByRole("button", { name: "Notifications", exact: true }).click();

	const invite = page.getByRole("region", { name: "Notifications on this device" });

	await expect(invite.getByRole("button", { name: "Turn on" })).toBeVisible();
	await invite.getByRole("button", { name: "Not now" }).click();
	await expect(invite).toBeHidden();
	await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()) !== undefined)).toBe(true);

	await page.getByRole("link", { name: "Notification settings" }).click();
	await expect(page).toHaveURL(/\/student\/settings#notifications$/);
	await expect(page.getByRole("region", { name: "Notifications", exact: true }).getByRole("switch", { name: "This device" })).not.toBeChecked();
});
