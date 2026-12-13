import { expect, test } from "./fixtures";

test("the inbox offers notifications on a device that supports them", async ({ signIn }) => {
	const { page } = await signIn("student");

	await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
	await page.reload();
	await page.getByRole("button", { name: "Notifications", exact: true }).click();

	const device = page.getByRole("region", { name: "Notifications on this device" });

	await expect(device.getByRole("button", { name: "Turn on notifications" })).toBeVisible();
	await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()) !== undefined)).toBe(true);
});
