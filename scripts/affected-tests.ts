const SELECTABLE = /^(lib\/[^/]+\.ts|tests\/[^/]+\.test\.ts)$/;

export async function affectedTests(changed: string[]) {
	if (!changed.length || !changed.every((file) => SELECTABLE.test(file))) return null;

	const tests = [...new Bun.Glob("tests/**/*.test.ts").scanSync(".")];

	const backend = [...new Bun.Glob("convex/**/*.ts").scanSync(".")]
		.filter((path) => !path.endsWith(".d.ts"));

	const { metafile } = await Bun.build({
		entrypoints: [...tests, ...backend],
		packages: "external",
		target: "bun",
		metafile: true,
	});

	if (!metafile) return null;

	const selected = new Set<string>();
	const matched = new Set<string>();

	for (const { inputs, entryPoint } of Object.values(metafile.outputs)) {
		const hits = changed.filter((file) => Object.hasOwn(inputs, file));

		if (!hits.length) continue;

		if (!entryPoint || !tests.includes(entryPoint)) return null;

		selected.add(entryPoint);

		for (const file of hits) matched.add(file);
	}

	return matched.size === changed.length ? [...selected] : null;
}

export async function pullRequestTests() {
	const diff = Bun.spawnSync(["git", "diff", "--no-renames", "--name-only", "-z", "HEAD^1", "HEAD"]);

	if (diff.exitCode !== 0) return null;

	return affectedTests(diff.stdout.toString().split("\0").filter(Boolean));
}
