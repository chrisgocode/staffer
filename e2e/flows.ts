import { expect, type Page } from "@playwright/test";
import { testIds } from "../lib/test-ids";

export function upcomingEvent(page: Page, title: string) {
	return page.getByTestId(testIds.upcomingEvent).filter({ hasText: title });
}

export async function signUpForEvent(page: Page, title: string) {
	await upcomingEvent(page, title).click();

	const dialog = page.getByRole("dialog", { name: title });

	await dialog.getByLabel("Start Time").fill("10:00");
	await dialog.getByLabel("End Time").fill("11:00");
	await dialog.getByRole("button", { name: "Sign Up for Event" }).click();

	await expect(dialog).toBeHidden();
}
