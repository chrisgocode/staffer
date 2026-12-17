import { expect, test } from "./fixtures";
import { seedSemester } from "./convex";
import { centerOf, mouseDrag } from "./flows";

test.skip(({ isMobile }) => isMobile, "the week editor runs on desktop");

test("draw a semester shift, publish it and reopen it in the original week", async ({ signIn }) => {
	const { page, email } = await signIn("admin");
	const student = await signIn("student");
	const semester = await seedSemester(email);
	await page.goto("/admin/schedule?calendar=fullcalendar");

	async function choose() {
		await page.getByRole("combobox", { name: "Semester" }).click();
		await page.getByRole("option", { name: semester, exact: true }).click();
	}

	await choose();
	const week = page.getByRole("region", { name: "Weekly schedule" });
	await expect(week.getByRole("button", { name: "Monday", exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Highlight " + student.name }).click();
	const { x } = await centerOf(week.getByRole("button", { name: "Monday", exact: true }));
	const start = await centerOf(week.getByText("9:00 AM", { exact: true }));
	const end = await centerOf(week.getByText("11:00 AM", { exact: true }));
	await mouseDrag(page, { x, y: start.y + 4 }, { x, y: end.y - 4 });
	const label = student.name + ", 9:00 AM – 11:00 AM";
	await expect(week.getByRole("button", { name: label })).toBeVisible();
	await page.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(page.getByText("Schedule published", { exact: true })).toBeVisible();
	await page.goto("/admin/schedule");
	await choose();
	await expect(week.getByRole("button", { name: label })).toBeVisible();
});

test("draw before choosing a student, then drag from the roster, move and resize", async ({
	signIn,
}) => {
	const { page, email } = await signIn("admin");
	const student = await signIn("student");
	const semester = await seedSemester(email);
	await page.goto("/admin/schedule?calendar=fullcalendar");
	await page.getByRole("combobox", { name: "Semester" }).click();
	await page.getByRole("option", { name: semester, exact: true }).click();
	const week = page.getByRole("region", { name: "Weekly schedule" });
	const monday = await centerOf(week.getByRole("button", { name: "Monday", exact: true }));
	const tuesday = await centerOf(week.getByRole("button", { name: "Tuesday", exact: true }));
	const start = await centerOf(week.getByText("9:00 AM", { exact: true }));
	const end = await centerOf(week.getByText("11:00 AM", { exact: true }));
	const from = { x: monday.x, y: start.y + 5 };
	await mouseDrag(page, from, { x: monday.x, y: end.y - 5 });
	const dialog = page.getByRole("dialog");
	await expect(dialog).toContainText("Monday · 9:00 AM – 11:00 AM");
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(dialog).toBeHidden();
	await mouseDrag(
		page,
		await centerOf(page.getByRole("button", { name: "Highlight " + student.name })),
		from,
	);
	const shift = week.getByRole("button", { name: student.name + ", 9:00 AM – 10:00 AM" });
	await expect(shift).toBeVisible();
	const center = await centerOf(shift);
	await mouseDrag(page, center, { x: tuesday.x, y: center.y });
	await expect.poll(async () => Math.abs((await centerOf(shift)).x - tuesday.x)).toBeLessThan(8);
	const box = await shift.boundingBox();

	if (!box) throw Error("Missing shift");
	const bottom = box.y + box.height - 3;
	await mouseDrag(page, { x: tuesday.x, y: bottom }, { x: tuesday.x, y: bottom + box.height });
	await expect(
		week.getByRole("button", { name: student.name + ", 9:00 AM – 11:00 AM" }),
	).toBeVisible();
});

test("draw a shift in a student's Day lane and hand it to another student", async ({
	signIn,
}) => {
	const { page, email } = await signIn("admin");
	const first = await signIn("student");
	const second = await signIn("student");
	const semester = await seedSemester(email);
	await page.goto("/admin/schedule?calendar=fullcalendar");
	await page.getByRole("combobox", { name: "Semester" }).click();
	await page.getByRole("option", { name: semester, exact: true }).click();
	await page.getByRole("button", { name: "Tuesday", exact: true }).click();
	const lanes = page.getByRole("region", { name: "Day schedule" });
	await expect(page.getByRole("button", { name: "Tue", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	const header = (name: string) => lanes.getByTitle(name, { exact: true });
	const lane = await centerOf(header(first.name));
	const start = await centerOf(lanes.getByText("9:00 AM", { exact: true }));
	const end = await centerOf(lanes.getByText("11:00 AM", { exact: true }));
	await mouseDrag(page, { x: lane.x, y: start.y + 5 }, { x: lane.x, y: end.y - 5 });
	const range = ", 9:00 AM – 11:00 AM";
	const shift = lanes.getByRole("button", { name: first.name + range });
	await expect(shift).toBeVisible();
	await expect(header(first.name)).toContainText("2 h");
	const target = await centerOf(header(second.name));
	const center = await centerOf(shift);
	await mouseDrag(page, center, { x: target.x, y: center.y });
	await expect(lanes.getByRole("button", { name: second.name + range })).toBeVisible();
	await expect(header(first.name)).toContainText("0 h");
});
