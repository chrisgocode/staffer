import { expect, expectMobileBasics, test } from "./fixtures";

const IPHONE_SAFARI =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

test.describe("on iPhone Safari", () => {
	test.use({ userAgent: IPHONE_SAFARI });

	test("a signed-in student sees the Add to Home Screen hint once, above the tab bar, and it stays dismissed after a reload", async ({
		signIn,
	}) => {
		const { page } = await signIn("student");
		const hint = page.getByRole("region", { name: "Add to Home Screen" });
		const tabBar = page.getByRole("navigation", { name: "Main" });

		await expect(hint).toBeVisible();
		await expect(hint).toContainText("Share");

		const hintBox = await hint.boundingBox();
		const tabBarBox = await tabBar.boundingBox();

		expect(hintBox).not.toBeNull();
		expect(tabBarBox).not.toBeNull();
		expect((hintBox?.y ?? 0) + (hintBox?.height ?? 0)).toBeLessThanOrEqual(
			tabBarBox?.y ?? 0,
		);

		if (test.info().project.name === "phone") await expectMobileBasics(page);

		await hint.getByRole("button", { name: "Dismiss" }).click();
		await expect(hint).toBeHidden();

		await page.reload();
		await expect(page.getByRole("link", { name: "Schedule", exact: true })).toBeVisible();
		await page.waitForLoadState("networkidle");
		await expect(hint).toBeHidden();
	});
});
