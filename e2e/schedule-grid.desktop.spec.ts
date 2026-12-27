import type { Page } from "@playwright/test";
import { purgeAccount, seedSemester, seedStaffSchedule } from "./convex";
import { expect, test } from "./fixtures";
import {
	centerOf,
	gridPoint,
	holdableLiveUpdates,
	mouseDrag,
	openOwnSchedule,
	touchDrag,
	touchTap,
} from "./flows";

const LONG_PRESS_MS = 400;

test.use({ hasTouch: true, viewport: { width: 1280, height: 1400 } });

test.skip(({ isMobile }) => isMobile, "the week grid editor is a desktop layout");

function shiftOf(page: Page, name: string, times = "") {
	return page
		.getByRole("region", { name: /^(Weekly|Day) schedule$/ })
		.getByRole("button", { name: `${name}, ${times}` });
}

async function bottomEdgeOf(shift: ReturnType<typeof shiftOf>) {
	const box = await shift.boundingBox();

	if (!box) throw new Error("the shift has no box on screen");

	return { x: box.x + box.width / 2, y: box.y + box.height - 3, height: box.height };
}

test("a scheduler draws a shift for the selected student and publishes it", async ({ signIn }) => {
	const [{ page, email }, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(email);
	await openOwnSchedule(page, semester);
	await page.getByRole("button", { name: "Highlight " + staff.name }).click();
	await mouseDrag(page, await gridPoint(page, "Monday", 9), await gridPoint(page, "Monday", 11));
	const drawn = shiftOf(page, staff.name, "9:00 AM – 11:15 AM");
	await expect(drawn).toBeVisible();
	await page.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(page.getByText("Schedule published", { exact: true })).toBeVisible();
	await openOwnSchedule(page, semester);
	await expect(drawn).toBeVisible();
});

test("drawing with nobody selected asks which student works those times", async ({ signIn }) => {
	const [{ page, email }, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	await openOwnSchedule(page, await seedSemester(email));
	await mouseDrag(page, await gridPoint(page, "Monday", 9), await gridPoint(page, "Monday", 11));
	const dialog = page.getByRole("dialog");
	await expect(dialog).toContainText("Monday · 9:00 AM – 11:15 AM");
	await dialog.getByRole("button", { name: staff.name }).click();
	await expect(dialog.getByLabel("Start")).toHaveValue("09:00");
	await expect(dialog.getByLabel("End")).toHaveValue("11:15");
});

test("an admin places a staff member by touch, resizes the shift and deletes it from its details", async ({
	signIn,
}) => {
	const [{ page, email }, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const holdLiveUpdates = await holdableLiveUpdates(page);
	await openOwnSchedule(page, await seedSemester(email));
	const member = page.getByRole("button", { name: "Highlight " + staff.name });
	await expect(member).toBeVisible();
	await holdLiveUpdates(async () => {
		await member.scrollIntoViewIfNeeded();
		await touchDrag(page, await centerOf(member), await gridPoint(page, "Wednesday", 10));
	});
	await expect(shiftOf(page, staff.name, "10:00 AM – 11:00 AM")).toBeVisible();
	await expect(page.getByText(/^Edited by/)).toBeVisible();

	const shift = shiftOf(page, staff.name);
	const placed = await centerOf(shift);

	const hour =
		(await gridPoint(page, "Wednesday", 11)).y - (await gridPoint(page, "Wednesday", 10)).y;

	await touchDrag(page, placed, { x: placed.x, y: placed.y + hour }, LONG_PRESS_MS);
	await expect(shiftOf(page, staff.name, "11:00 AM – 12:00 PM")).toBeVisible();

	const held = await centerOf(shift);
	await touchDrag(page, held, held, LONG_PRESS_MS);
	const edge = await bottomEdgeOf(shift);
	await touchDrag(page, edge, { x: edge.x, y: edge.y + hour });
	await expect(shiftOf(page, staff.name, "11:00 AM – 1:00 PM")).toBeVisible();

	await touchTap(page, await centerOf(shift));
	const details = page.getByRole("dialog", { name: `${staff.name}'s shift` });
	await details.getByRole("button", { name: "Delete shift" }).click();
	await expect(shift).toHaveCount(0);
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(shift).toHaveCount(1);
});

test("the open semester stays selected when another semester becomes the default", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const { page } = admin;

	const semester = await seedSemester(admin.email, {
		semester: "Fall 2026",
		startDate: "2000-01-01",
		endDate: "2100-12-31",
	});

	await openOwnSchedule(page, semester);

	const earlier = await seedSemester(admin.email, {
		semester: "Summer 2026",
		startDate: "1999-01-01",
		endDate: "2100-12-31",
	});

	const picker = page.getByRole("combobox", { name: "Semester" });

	await picker.click();
	await expect(page.getByRole("option", { name: earlier, exact: true })).toBeVisible();
	await page.keyboard.press("Escape");

	await expect(picker).toHaveText(semester);
});

test("an admin moves and resizes a shift with the mouse and sees the student's week total", async ({
	signIn,
}) => {
	const [{ page, email }, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(email);
	await seedStaffSchedule(email, {
		shifts: [
			{ staffEmail: staff.email, dayOfWeek: 0, startTime: "10:00", endTime: "12:00" },
			{ staffEmail: staff.email, dayOfWeek: 1, startTime: "14:00", endTime: "16:00" },
		],
	});
	await openOwnSchedule(page, semester);
	await mouseDrag(
		page,
		await centerOf(shiftOf(page, staff.name, "10:00 AM – 12:00 PM")),
		await gridPoint(page, "Tuesday", 14),
	);
	await expect(page.getByText(`Overlaps ${staff.name}'s shift 2:00 PM – 4:00 PM`)).toBeVisible();
	await expect(shiftOf(page, staff.name)).toHaveCount(2);

	await mouseDrag(
		page,
		await centerOf(shiftOf(page, staff.name, "10:00 AM – 12:00 PM")),
		await gridPoint(page, "Thursday", 17),
	);
	const moved = shiftOf(page, staff.name, "4:00 PM – 6:00 PM");
	await expect(moved).toBeVisible();
	const { x, y, height } = await bottomEdgeOf(moved);
	expect(x).toBeCloseTo((await gridPoint(page, "Thursday", 17)).x, -1);

	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x, y + height / 2, { steps: 8 });
	await expect(page.getByText("4:00 PM – 7:00 PM · 3 h · 5 h this week")).toBeVisible();
	await page.mouse.up();
	await expect(shiftOf(page, staff.name, "4:00 PM – 7:00 PM")).toBeVisible();
});

test("an admin adds a shift from the staff list with the keyboard", async ({ signIn }) => {
	const [admin, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(admin.email);
	const { page } = admin;

	await openOwnSchedule(page, semester);

	const add = page.getByRole("button", { name: `Add a shift for ${staff.name}` });
	await add.focus();
	await page.keyboard.press("Enter");

	const sheet = page.getByRole("dialog", { name: `New shift for ${staff.name}` });
	await sheet.getByLabel("Day").selectOption("Thursday");
	await sheet.getByRole("button", { name: "Add shift" }).press("Enter");

	await expect(sheet).toBeHidden();
	await expect(shiftOf(page, staff.name, "10:00 AM – 12:00 PM")).toBeVisible();
});

test("a shift being dragged survives another shift arriving in the draft", async ({ signIn }) => {
	const [{ page, email }, first, second] = await Promise.all([
		signIn("admin"),
		signIn("student"),
		signIn("student"),
	]);

	const semester = await seedSemester(email);

	const firstShift = {
		staffEmail: first.email,
		dayOfWeek: 0,
		startTime: "10:00",
		endTime: "12:00",
	};

	await seedStaffSchedule(email, { shifts: [firstShift] });
	await openOwnSchedule(page, semester);
	const from = await centerOf(shiftOf(page, first.name));
	const to = await gridPoint(page, "Thursday", 15);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 8 });
	await seedStaffSchedule(email, {
		shifts: [
			firstShift,
			{ staffEmail: second.email, dayOfWeek: 4, startTime: "13:00", endTime: "15:00" },
		],
	});
	await expect(page.getByRole("button", { name: `Highlight ${second.name}` })).toContainText("2h");
	await page.mouse.up();
	await expect(shiftOf(page, first.name, "2:00 PM – 4:00 PM")).toBeVisible();
	await expect(shiftOf(page, first.name)).toHaveCount(1);
	await expect(shiftOf(page, second.name)).toHaveCount(1);
});

test("keyboard users read a shift's details and open it", async ({ signIn }) => {
	const [{ page, email }, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(email);
	await seedStaffSchedule(email, {
		shifts: [{ staffEmail: staff.email, dayOfWeek: 0, startTime: "10:00", endTime: "12:00" }],
	});
	await openOwnSchedule(page, semester);
	await expect(page.getByRole("columnheader", { name: "Friday", exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Friday", exact: true }).focus();
	await page.keyboard.press("Tab");
	await expect(shiftOf(page, staff.name)).toBeFocused();
	await expect(page.getByRole("tooltip")).toContainText("10:00 AM – 12:00 PM · 2 h");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("dialog", { name: `${staff.name}'s shift` })).toBeVisible();
});

test("a scheduler can highlight a student and inspect Friday without losing the selection", async ({
	signIn,
}) => {
	const [admin, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(admin.email);
	const { page } = admin;
	await openOwnSchedule(page, semester);
	const highlight = page.getByRole("button", { name: "Highlight " + staff.name });
	await highlight.click();
	await expect(highlight).toHaveAttribute("aria-pressed", "true");
	await page.getByRole("button", { name: "Friday", exact: true }).click();
	await expect(page.getByRole("button", { name: "Fri", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await page.getByRole("button", { name: "Week", exact: true }).click();
	await expect(highlight).toHaveAttribute("aria-pressed", "true");
});

test("a scheduler can copy a shift, undo and cancel a drag in fullscreen", async ({ signIn }) => {
	const [{ page, email }, staff] = await Promise.all([signIn("admin"), signIn("student")]);
	const semester = await seedSemester(email);
	await seedStaffSchedule(email, {
		shifts: [{ staffEmail: staff.email, dayOfWeek: 0, startTime: "10:00", endTime: "12:00" }],
	});
	await openOwnSchedule(page, semester);
	await page.getByRole("button", { name: "Schedule options" }).click();
	await page.getByRole("button", { name: "Enter fullscreen" }).click();
	const shifts = shiftOf(page, staff.name);
	const status = page.getByText(/h this week$/);
	const start = await centerOf(shifts);
	const destination = await gridPoint(page, "Tuesday", 12);
	await page.keyboard.down("Alt");
	await mouseDrag(page, start, destination);
	await page.keyboard.up("Alt");
	await expect(shifts).toHaveCount(2);
	await page.keyboard.press("Control+z");
	await expect(shifts).toHaveCount(1);
	const from = await centerOf(shifts);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(destination.x, destination.y, { steps: 8 });
	await expect(status).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(status).toBeHidden();
	await page.mouse.up();
	await expect(shiftOf(page, staff.name, "10:00 AM – 12:00 PM")).toHaveCount(1);
	expect((await centerOf(shifts)).x).toBeCloseTo(from.x, 0);
	await page.getByRole("button", { name: "Exit fullscreen" }).click();
});

test("a scheduler draws in a student's Day lane, hands the shift over and adds one by keyboard", async ({
	signIn,
}) => {
	const [{ page, email }, first, second] = await Promise.all([
		signIn("admin"),
		signIn("student"),
		signIn("student"),
	]);

	const holdLiveUpdates = await holdableLiveUpdates(page);
	await openOwnSchedule(page, await seedSemester(email));
	await page.getByRole("button", { name: "Tuesday", exact: true }).click();
	await expect(page.getByRole("button", { name: "Tue", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(page.getByRole("button", { name: `Add a shift for ${first.name}` })).toBeVisible();
	await holdLiveUpdates(async () => {
		await mouseDrag(page, await gridPoint(page, first.name, 9), await gridPoint(page, first.name, 11));
	});
	const drawn = shiftOf(page, first.name, "9:00 AM – 11:15 AM");
	await expect(drawn).toBeVisible();
	await holdLiveUpdates(async () => {
		const held = await centerOf(drawn);
		await mouseDrag(page, held, { x: (await gridPoint(page, second.name, 9)).x, y: held.y });
	});
	await expect(shiftOf(page, second.name, "9:00 AM – 11:15 AM")).toBeVisible();
	await expect(drawn).toBeHidden();
	await page
		.getByRole("button", { name: `Add a shift for ${first.name}, 0 h on Tuesday` })
		.press("Enter");
	const sheet = page.getByRole("dialog", { name: `New shift for ${first.name}` });
	await expect(sheet.getByLabel("Start")).toHaveValue("10:00");
	await expect(sheet.getByLabel("Day").locator("option:checked")).toHaveText("Tuesday");
});

test("a shift handed over in Day lands on the right student when another joins mid-drag", async ({
	signIn,
}) => {
	const [{ page, email }, leaving] = await Promise.all([signIn("admin"), signIn("student")]);
	const [first, second] = await Promise.all([signIn("student"), signIn("student")]);
	await Promise.all([leaving, first, second].map((student) => student.page.close()));
	const holdLiveUpdates = await holdableLiveUpdates(page);
	const semester = await seedSemester(email);
	await seedStaffSchedule(email, {
		shifts: [{ staffEmail: first.email, dayOfWeek: 1, startTime: "09:00", endTime: "11:00" }],
	});
	await openOwnSchedule(page, semester);
	await page.getByRole("button", { name: "Tuesday", exact: true }).click();
	const held = shiftOf(page, first.name, "9:00 AM – 11:00 AM");
	const laneOf = (name: string) => page.getByRole("button", { name: `Add a shift for ${name}` });
	await expect(held).toBeVisible();
	await expect(laneOf(leaving.name)).toBeVisible();
	await expect(laneOf(second.name)).toBeVisible();
	let joining = "";
	await holdLiveUpdates(async () => {
		joining = (await signIn("student")).name;
		await purgeAccount(leaving.email);
		await held.hover();
		await page.mouse.down();
		const { y } = await centerOf(held);
		await page.mouse.move((await gridPoint(page, second.name, 9)).x, y, { steps: 8 });
	});
	await expect(laneOf(leaving.name)).toHaveCount(0);
	await page.mouse.up();
	await expect(shiftOf(page, second.name, "9:00 AM – 11:00 AM")).toBeVisible();
	await expect(held).toHaveCount(0);
	await expect(laneOf(joining)).toBeVisible();
});

test("the whole week editor fits a laptop screen and later hours scroll inside the grid", async ({
	signIn,
}) => {
	const { page, email } = await signIn("admin");
	const semester = await seedSemester(email);
	await page.setViewportSize({ width: 1470, height: 798 });
	await openOwnSchedule(page, semester);
	const week = page.getByRole("region", { name: "Weekly schedule" });
	await expect(page.getByLabel("Hourly coverage")).toBeHidden();
	const options = page.getByRole("button", { name: "Schedule options" });
	await expect(options).toBeVisible();

	const overflow = () =>
		page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

	expect(await overflow()).toBe(0);
	await page.setViewportSize({ width: 1280, height: 680 });
	await options.click();
	await page.getByLabel("Show staff").uncheck();
	await expect(page.getByRole("searchbox")).toBeHidden();
	await page.getByLabel("Hourly coverage").check();
	await page.keyboard.press("Escape");
	await expect(page.getByLabel("Hourly coverage")).toBeHidden();
	expect(await overflow()).toBe(0);
	const grid = await centerOf(week);
	await page.mouse.move(grid.x, grid.y + 60);
	await page.mouse.wheel(0, 2000);
	await expect(week.getByText("8:00 PM", { exact: true })).toBeInViewport();
	await expect(week.getByRole("button", { name: "Friday", exact: true })).toBeInViewport();
	await page.getByRole("button", { name: "Schedule options" }).click();
	await page.getByRole("button", { name: "Enter fullscreen" }).click();
	await expect(week).toBeInViewport({ ratio: 1 });
});
