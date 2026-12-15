import { z } from "zod";

const DURATIONS_FILE = "e2e/durations.json";

const spec = z.object({
	title: z.string(),
	tests: z.array(z.object({
		projectName: z.string(),
		expectedStatus: z.string(),
		results: z.array(z.object({ duration: z.number() })),
	})),
});

type Suite = {
	title?: string;
	file?: string;
	specs?: z.infer<typeof spec>[];
	suites?: Suite[];
};

const suite: z.ZodType<Suite> = z.lazy(() => z.object({
	title: z.string().optional(),
	file: z.string().optional(),
	specs: z.array(spec).optional(),
	suites: z.array(suite).optional(),
}));

export const playwrightReport = z.object({ suites: z.array(suite) });

type PlaywrightReport = z.infer<typeof playwrightReport>;

const durations = z.record(z.string(), z.number());

type ShardTest = { id: string; unit: string; skipped: boolean };

function reportedTests(report: PlaywrightReport) {
	const found: (ShardTest & { seconds: number | undefined })[] = [];

	const walk = (node: Suite, file: string, describes: string[]) => {
		for (const { title, tests } of node.specs ?? []) {
			for (const { projectName, expectedStatus, results } of tests) {
				const project = `[${projectName}]`;
				const id = [project, file, ...describes, title].join(" › ");
				const last = results.at(-1);

				found.push({
					id,
					unit: describes.length ? [project, file, describes[0]].join(" › ") : id,
					skipped: expectedStatus === "skipped",
					seconds: last && Math.round(last.duration / 100) / 10,
				});
			}
		}

		for (const child of node.suites ?? []) walk(child, file, [...describes, child.title ?? ""]);
	};

	for (const top of report.suites) walk(top, top.file ?? top.title ?? "", []);

	return found;
}

export function listedTests(report: PlaywrightReport) {
	return reportedTests(report).map(({ id, unit, skipped }) => ({ id, unit, skipped }));
}

export function recordedDurations(report: PlaywrightReport) {
	return Object.fromEntries(reportedTests(report).flatMap(({ id, skipped, seconds }) =>
		skipped || seconds === undefined ? [] : [[id, seconds] as const]));
}

export function planShards(
	tests: ShardTest[],
	recorded: Record<string, number>,
	total: number,
) {
	const known = Object.values(recorded).toSorted((a, b) => a - b);
	const median = known[Math.floor(known.length / 2)] ?? 1;
	const units = new Map<string, { ids: string[]; seconds: number }>();

	for (const { id, unit, skipped } of tests) {
		const entry = units.get(unit) ?? { ids: [], seconds: 0 };

		entry.ids.push(id);
		entry.seconds += skipped ? 0 : recorded[id] ?? median;
		units.set(unit, entry);
	}

	const shards = Array.from({ length: total }, () => ({ ids: [] as string[], seconds: 0 }));

	const order = [...units].toSorted(([nameA, a], [nameB, b]) =>
		b.seconds - a.seconds || (nameA < nameB ? -1 : 1));

	for (const [, { ids, seconds }] of order) {
		const target = shards.reduce((least, shard) => shard.seconds < least.seconds ? shard : least);

		target.ids.push(...ids);
		target.seconds += seconds;
	}

	return shards.map(({ ids }) => ids.toSorted());
}

async function plan(current: number, total: number) {
	const listing = Bun.spawnSync(["node_modules/.bin/playwright", "test", "--list", "--reporter=json"]);

	if (listing.exitCode !== 0) throw new Error(listing.stderr.toString());

	const tests = listedTests(playwrightReport.parse(JSON.parse(listing.stdout.toString())));
	const recorded = durations.parse(await Bun.file(DURATIONS_FILE).json());

	process.stdout.write(`${planShards(tests, recorded, total)[current - 1].join("\n")}\n`);
}

async function record(reports: string[]) {
	const recorded = await Promise.all(reports.map(async (path) =>
		recordedDurations(playwrightReport.parse(await Bun.file(path).json()))));

	const sorted = Object.fromEntries(recorded.flatMap(Object.entries).toSorted(([a], [b]) => a < b ? -1 : 1));

	await Bun.write(DURATIONS_FILE, `${JSON.stringify(sorted, null, "\t")}\n`);
	console.info(`Recorded ${Object.keys(sorted).length} test durations in ${DURATIONS_FILE}`);
}

if (import.meta.main) {
	const [command, ...args] = process.argv.slice(2);

	if (command === "plan") await plan(Number(args[0]), Number(args[1]));
	else if (command === "record") await record(args);
	else throw new Error("Usage: bun scripts/e2e-shards.ts plan <current> <total> | record <report.json>...");
}
