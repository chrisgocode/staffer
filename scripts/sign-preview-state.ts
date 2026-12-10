import {
	previewOriginFromState,
	signPreviewState,
} from "../convex/previewOAuthState";

async function previewState(
	secret: string | undefined,
	origin: string | undefined,
): Promise<string> {
	if (!secret) throw new Error("PREVIEW_OAUTH_STATE_SECRET is not set.");

	if (!origin) {
		throw new Error(
			"Usage: bun scripts/sign-preview-state.ts <preview site origin>",
		);
	}

	const state = await signPreviewState(secret, origin);

	if ((await previewOriginFromState(secret, state)) !== origin) {
		throw new Error(`Not a bare https://*.convex.site origin: ${origin}`);
	}

	return state;
}

try {
	const state = await previewState(
		process.env.PREVIEW_OAUTH_STATE_SECRET,
		process.argv[2],
	);

	process.stdout.write(`${state}\n`);
} catch (error) {
	process.stderr.write(
		`${error instanceof Error ? error.message : String(error)}\n`,
	);
	process.exit(1);
}
