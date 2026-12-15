import { expect, test } from "./fixtures";

test.skip(process.env.E2E_DEMO !== "1", "Requires a preview seeded with demo accounts");

for (const role of ["admin", "student", "event manager"]) {
	test(`demo ${role} lands on the active home tab`, async ({ page }) => {
		const admin = role === "admin";
		const heading = admin ? "Today" : "Home";
		await page.goto("/");
		await page.getByRole("button", { name: "Sign in as demo " + role }).click();

		await expect(page).toHaveURL(admin ? "/admin" : "/student");
		await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
		const nav = page.getByRole("navigation", { name: "Main" });

		await expect(nav.getByRole("link", { name: heading, exact: true })).toHaveAttribute("aria-current", "page");
		await expect(nav.getByRole("link")).toHaveCount(role === "event manager" ? 5 : 4);
	});
}
