import type { googleProvider } from "../../convex/previewGoogle";
/* oxlint-disable typescript/no-unsafe-assignment, typescript/no-unsafe-call, typescript/no-unsafe-member-access, typescript/no-unsafe-return, typescript/no-unsafe-argument, typescript/no-unsafe-type-assertion */
import { getAuthorizationUrl } from "../../node_modules/@convex-dev/auth/dist/server/oauth/authorizationUrl.js";
import { handleOAuth } from "../../node_modules/@convex-dev/auth/dist/server/oauth/callback.js";
import {
	defaultCookiesOptions,
	oAuthConfigToInternalProvider,
} from "../../node_modules/@convex-dev/auth/dist/server/oauth/convexAuth.js";
// @ts-expect-error
import { configDefaults } from "../../node_modules/@convex-dev/auth/dist/server/provider_utils.js";

export async function oauthOptions(
	providerConfig: ReturnType<typeof googleProvider>,
	providerId: string,
) {
	const [provider] = configDefaults({ providers: [providerConfig] }).providers;

	return {
		provider: await oAuthConfigToInternalProvider(provider),
		cookies: defaultCookiesOptions(providerId),
	};
}

export type OAuthOptions = Awaited<ReturnType<typeof oauthOptions>>;

export async function signInStep(options: OAuthOptions): Promise<{
	redirect: string;
	cookies: Array<{ name: string; value: string }>;
	signature: string;
}> {
	return await getAuthorizationUrl(options);
}

export async function callbackStep(
	params: Record<string, string>,
	cookies: Record<string, string>,
	options: OAuthOptions,
): Promise<{
	profile: { sub?: string | null; email?: string | null; name?: string | null };
	signature: string;
}> {
	return await handleOAuth(params, cookies, options);
}
