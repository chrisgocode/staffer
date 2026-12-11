import { expect, type Locator, type Page } from "@playwright/test";
import { GRID_END_HOUR, GRID_START_HOUR } from "../lib/schedule-utils";
import { testIds } from "../lib/test-ids";

export function upcomingEvent(page: Page, title: string) {
	return page.getByTestId(testIds.upcomingEvent).filter({ hasText: title });
}

export async function signUpForEvent(page: Page, title: string) {
	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Events", exact: true })
		.click();
	await upcomingEvent(page, title).click();

	const dialog = page.getByRole("dialog", { name: title });

	await dialog.getByLabel("Start Time").fill("10:00");
	await dialog.getByLabel("End Time").fill("11:00");
	await dialog.getByRole("button", { name: "Sign Up for Event" }).click();

	await expect(dialog).toBeHidden();
}

export type Point = { x: number; y: number };

const DRAG_STEPS = 8;

type TouchEvent = {
	type: "touchStart" | "touchMove" | "touchEnd";
	touchPoints: Point[];
};

export async function centerOf(locator: Locator): Promise<Point> {
	const box = await locator.boundingBox();

	if (!box) throw new Error("element has no box on screen");

	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function gridPoint(
	page: Page,
	day: string,
	hour: number,
): Promise<Point> {
	const box = await page.getByRole("region", { name: day }).boundingBox();

	if (!box) throw new Error(`${day} has no box on screen`);

	const hoursShown = GRID_END_HOUR - GRID_START_HOUR;

	return {
		x: box.x + box.width / 2,
		y: box.y + ((hour - GRID_START_HOUR) / hoursShown) * box.height,
	};
}

function between(from: Point, to: Point, step: number): Point {
	const progress = step / DRAG_STEPS;

	return {
		x: from.x + (to.x - from.x) * progress,
		y: from.y + (to.y - from.y) * progress,
	};
}

export async function touchDrag(page: Page, from: Point, to: Point) {
	const touch = await page.context().newCDPSession(page);

	const moves = Array.from({ length: DRAG_STEPS }, (_, index) => ({
		type: "touchMove" as const,
		touchPoints: [between(from, to, index + 1)],
	}));

	const gesture: TouchEvent[] = [
		{ type: "touchStart", touchPoints: [from] },
		...moves,
		{ type: "touchEnd", touchPoints: [] },
	];

	await gesture.reduce<Promise<unknown>>(
		(previous, event) =>
			previous.then(() => touch.send("Input.dispatchTouchEvent", event)),
		Promise.resolve(),
	);

	await touch.detach();
}

export async function touchTap(page: Page, at: Point) {
	await touchDrag(page, at, at);
}

export async function mouseDrag(page: Page, from: Point, to: Point) {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: DRAG_STEPS });
	await page.mouse.up();
}

export async function openOwnSchedule(page: Page, semester: string) {
	await page.goto("/admin/schedule");
	await page.getByRole("combobox", { name: "Semester" }).click();
	await page.getByRole("option", { name: semester, exact: true }).click();
	await expect(page.getByRole("combobox", { name: "Semester" })).toHaveText(
		semester,
	);
}

export async function expectShiftTimes(
	page: Page,
	shift: Locator,
	times: { start: string; end: string },
) {
	await shift.click();

	const details = page.getByRole("dialog", { name: "Shift Details" });

	await expect(details.getByText(times.start, { exact: true })).toBeVisible();
	await expect(details.getByText(times.end, { exact: true })).toBeVisible();

	await page.keyboard.press("Escape");
	await expect(details).toBeHidden();
}
