import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { z } from "zod";

const report = z.object({
	diagnostics: z.array(z.object({ filename: z.string(), message: z.string() })),
});

export function lintFixtures(rule: string, sources: string[]) {
	const dir = mkdtempSync(join(tmpdir(), "staffer-lint-"));

	try {
		const config = join(dir, ".oxlintrc.json");

		writeFileSync(config, JSON.stringify({
			categories: { correctness: "off" },
			jsPlugins: [resolve(import.meta.dir, "../../lint/staffer-plugin.mts")],
			rules: { [rule]: "error" },
		}));

		const files = sources.map((source, index) => {
			const file = join(dir, `${index}.ts`);

			writeFileSync(file, source);

			return file;
		});

		const result = Bun.spawnSync([
			resolve(import.meta.dir, "../../node_modules/.bin/oxlint"),
			"-c", config, "--format", "json", ...files,
		]);

		const { diagnostics } = report.parse(JSON.parse(result.stdout.toString()));

		return (source: string) => diagnostics
			.filter(({ filename }) => basename(filename) === `${sources.indexOf(source)}.ts`)
			.map(({ message }) => message);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
