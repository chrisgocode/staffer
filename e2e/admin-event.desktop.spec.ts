import { randomUUID } from "node:crypto";
import { dateInNewYork } from "../lib/read-only-schedule";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin creates an event and can edit it from the list and event page", async ({
	signIn,
}) => {
	const { page } = await signIn("admin");
	const title = "Workshop " + randomUUID().slice(0, 8);
	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Events", exact: true })
		.click();
	await expect(page).toHaveURL("/admin/events");
	await page.getByRole("button", { name: "Create new event" }).click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByLabel("Start Time")).toHaveAttribute("step", "900");
	await dialog.getByLabel("Event Title").fill(title);
	await dialog
		.getByLabel("Date", { exact: true })
		.fill(dateInNewYork(new Date(Date.now() + 86400000)));
	await dialog.getByLabel("Location").fill("Main Hall");
	await dialog.getByLabel("Start Time").fill("10:15");
	await dialog.getByLabel("End Time").fill("12:30");
	await dialog.getByLabel("Total Spots").fill("4");
	const save = dialog.getByRole("button", { name: "Create Event", exact: true });
	await expect(save).toBeInViewport({ ratio: 1 });

	if (test.info().project.name === "phone") await expectMobileBasics(page);
	await save.click();
	await expect(dialog).toBeHidden();
	const row = page.getByRole("button", { name: title, exact: true });
	await expect(row).toBeVisible();
	await page.getByRole("button", { name: "Edit " + title }).click();
	await expect(dialog.getByLabel("Event Title")).toHaveValue(title);
	await page.goBack();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL("/admin/events");
	await row.click();
	await page.getByRole("button", { name: "Edit event" }).click();
	await expect(dialog.getByLabel("Start Time")).toHaveValue("10:15");
	await dialog.getByLabel("Location").fill("Room 212");
	await dialog.getByRole("button", { name: "Save Changes" }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText("Room 212", { exact: true })).toBeVisible();
});
