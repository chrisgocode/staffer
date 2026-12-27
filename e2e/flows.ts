import { expect, type Locator, type Page } from "@playwright/test";
import { z } from "zod";
import { formatTime } from "../lib/date-utils";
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

export async function gridPoint(page: Page, column: string, hour: number): Promise<Point> {
	const calendar = page.getByRole("region", { name: /^(Weekly|Day) schedule$/ });
	const header = calendar.getByRole("button", { name: new RegExp(`^(Add a shift for )?${column}\\b`) });
	const label = calendar.getByText(formatTime(`${String(hour).padStart(2, "0")}:00`), { exact: true });

	return { x: (await centerOf(header)).x, y: (await centerOf(label)).y + 4 };
}

function between(from: Point, to: Point, step: number): Point {
	const progress = step / DRAG_STEPS;

	return {
		x: from.x + (to.x - from.x) * progress,
		y: from.y + (to.y - from.y) * progress,
	};
}

export async function touchDrag(page: Page, from: Point, to: Point, holdMs = 0) {
	const touch = await page.context().newCDPSession(page);

	const moves = Array.from({ length: DRAG_STEPS }, (_, index) => ({
		type: "touchMove" as const,
		touchPoints: [between(from, to, index + 1)],
	}));

	await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
	await page.waitForTimeout(holdMs);

	const gesture: TouchEvent[] = [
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

export async function holdableLiveUpdates(page: Page) {
	let released = Promise.resolve();

	await page.routeWebSocket("**/sync", (socket) => {
		const server = socket.connectToServer();
		let delivered = Promise.resolve();

		server.onMessage((message) => {
			delivered = delivered.then(() => released).then(() => socket.send(message));
		});
	});

	return async (gesture: () => Promise<void>) => {
		const hold = Promise.withResolvers<void>();

		released = hold.promise;

		try {
			await gesture();
		} finally {
			hold.resolve();
		}
	};
}

const querySetChange = z.object({
	type: z.literal("ModifyQuerySet"),
	modifications: z.array(
		z.object({ type: z.string(), queryId: z.number(), udfPath: z.string().optional() }),
	),
});

const transition = z.looseObject({
	type: z.literal("Transition"),
	modifications: z.array(z.looseObject({ type: z.string(), queryId: z.number() })),
});

export async function breakableQueries(page: Page) {
	const broken = new Set<string>();

	await page.routeWebSocket("**/sync", (socket) => {
		const server = socket.connectToServer();
		const names = new Map<number, string>();

		socket.onMessage((message) => {
			const change = querySetChange.safeParse(JSON.parse(String(message))).data;

			for (const { queryId, udfPath } of change?.modifications ?? []) {
				if (udfPath) names.set(queryId, udfPath.replace(".js:", ":"));
			}

			server.send(message);
		});

		server.onMessage((message) => {
			const update = transition.safeParse(JSON.parse(String(message))).data;

			if (!update) {
				socket.send(message);

				return;
			}

			const modifications = update.modifications.map((modification) =>
				broken.has(names.get(modification.queryId) ?? "")
					? {
							type: "QueryFailed",
							queryId: modification.queryId,
							errorMessage: "Function execution timed out (maximum duration: 1s)",
							logLines: [],
							journal: null,
						}
					: modification,
			);

			socket.send(JSON.stringify({ ...update, modifications }));
		});
	});

	return {
		fail: (...queries: string[]) => {
			for (const query of queries) broken.add(query);
		},
		recover: () => broken.clear(),
	};
}
