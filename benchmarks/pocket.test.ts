import { test, setSystemTime } from "bun:test";
import type * as Grid from "../lib/shift-layout-utils";
import { chromium } from "@playwright/test";
import { api } from "../convex/_generated/api";
import { createEvent, createSemester, createSignup, newBackend, publishSchedule, signIn } from "../tests/support/convex";

function report(label: string, samples: number[], result: number | { bytes: number; rows: number }) {
	const sorted = samples.toSorted((a, b) => a - b);
	console.info(JSON.stringify({ label, medianMs: sorted[Math.floor(sorted.length / 2)], samples, result }));
}

async function sequential(count: number, run: (index: number) => Promise<void>) {
	for (let index = 0; index < count; index++) {
		// oxlint-disable-next-line no-await-in-loop
		await run(index);
	}
}

async function measure(label: string, query: () => Promise<object>) {
	const samples: number[] = [];
	let bytes = 0;
	let rows = 0;

	await sequential(13, async (i) => {
		const start = performance.now();
		const result = await query();

		if (i >= 2) samples.push(performance.now() - start);

		if (i === 12) {
			bytes = new TextEncoder().encode(JSON.stringify(result)).length;
			rows = Object.keys(result).length;
		}
	});

	report(label, samples, { bytes, rows });
}

test("Convex function timings with synthetic data", async () => {
	setSystemTime(new Date("2026-03-01T15:00:00Z"));
	const backend = newBackend();
	const admin = await signIn(backend, { name: "Admin", role: "ADMIN" });
	await createSemester(backend);
	const students: Awaited<ReturnType<typeof signIn>>[] = [];

	await sequential(24, async (i) => {
		students.push(await signIn(backend, { name: "Student " + i, role: "STUDENT" }));
	});

	await publishSchedule(admin, { shifts: students.map(({ userId }, i) => ({
		userId, dayOfWeek: i % 5, startTime: "09:00", endTime: "13:00",
	})) });
	const eventIds: Awaited<ReturnType<typeof createEvent>>[] = [];

	await sequential(28, async (i) => {
		const date = "2026-03-" + String(i + 1).padStart(2, "0");
		const eventId = await createEvent(backend, admin.userId, { date, spotsTotal: 12, spotsAvailable: 12 });
		eventIds.push(eventId);
		await sequential(8, async (j) => {
			await createSignup(backend, { eventId, student: students[(i + j) % students.length],
				status: j < 4 ? "SCHEDULED" : "PENDING" });
		});
	});

	await measure("approvals", () => admin.as.query(api.approvals.listPendingSignups, {}));
	await measure("calendar", () => students[0].as.query(
		process.env.BASELINE ? api.signups.getPublicEventSignupsBatch : api.signups.calendarNames, { eventIds },
	));
	await measure("my signups", () => students[0].as.query(
		process.env.BASELINE ? api.signups.getUserSignups : api.signups.mySignupSummaries, {},
	));
	setSystemTime();
}, 120000);

test("weekly grid layout in headless Chromium", async () => {
	const bundle = await Bun.build({ entrypoints: ["lib/shift-layout-utils.ts"], target: "browser", minify: true });
	const browser = await chromium.launch();
	const page = await browser.newPage();

	try {
		const results = await page.evaluate(async (source) => {
			const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
			// oxlint-disable-next-line typescript/no-unsafe-assignment
			const { calculateShiftLayout }: typeof Grid = await import(url);

			return [100, 500, 1500].map((count) => {
				const shifts = Array.from({ length: count }, (_, i) => {
					const hour = 8 + Math.floor(i / 5) % 10;

					return { _id: String(i), dayOfWeek: i % 5, startTime: String(hour).padStart(2, "0") + ":00",
						endTime: String(hour + 1).padStart(2, "0") + ":00" };
				});

				const samples: number[] = [];
				let checksum = 0;

				for (let i = 0; i < 15; i++) {
					const iterations = count === 100 ? 20 : 1;
					const start = performance.now();
					let layouts: ReturnType<typeof calculateShiftLayout>[] = [];

					for (let n = 0; n < iterations; n++) {
						layouts = Array.from({ length: 5 }, (_, day) => calculateShiftLayout(shifts, day));
					}

					if (i >= 4) samples.push((performance.now() - start) / iterations);
					checksum = layouts.flatMap((map) => [...map.values()]).reduce((sum, layout) => sum + layout.totalColumns + layout.column, 0);
				}

				return { count, samples, checksum };
			});
		}, await bundle.outputs[0].text());

		for (const { count, samples, checksum } of results) report("grid " + count, samples, checksum);
	} finally {
		await browser.close();
	}
}, 120000);
