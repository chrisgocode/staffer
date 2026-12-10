# Google sign-in on PR previews goes through a forwarder on production

Google only redirects to pre-registered URIs, every Convex preview backend gets a new `*.convex.site` host, and `@convex-dev/auth` has no redirect-proxy support. So a preview sends Google to one fixed route on production's Convex site, `GET /api/preview-oauth/callback/google`, which redirects on to the preview's own `/api/auth/callback/google` with the query unchanged. Production writes no rows and holds no preview credentials. Adapted from [contextus ADR 0004](https://github.com/chrisgocode/contextus/blob/main/docs/adr/0004-label-gated-previews.md).

- **CI signs the state, not the preview:** the OAuth `state` names the preview to forward to, as `base64url(origin).base64url(HMAC-SHA256(secret, origin))`, signed with `PREVIEW_OAUTH_STATE_SECRET` by `scripts/sign-preview-state.ts`. Only GitHub secrets and production Convex hold the secret, so PR code running in a preview can't mint a state for another origin. The forwarder also refuses anything but a bare `https://*.convex.site` origin, so a leaked secret can't make it an open redirect.
- **App code over a library patch:** the preview overrides (`convex/previewGoogle.ts`) use Convex Auth's existing seams: `authorization.params`, the `customFetch` hook, and replacing the exported `auth:store` with a mutation that delegates to Convex Auth's private `_handler`.
- **A separate Google OAuth client for previews,** whose only redirect URI is production's forwarder, so production's client secret never reaches a deployment running PR code. Previews also have their own JWT key pair, so a token a preview mints is never valid on production.
- **Rejected:** registering each preview's callback with Google by hand (the previous setup), and password or fake-provider sign-in on previews, which wouldn't behave like production.

## Consequences

The overrides depend on three behaviours of the installed Convex Auth: params landing on the Google URL, `customFetch` being read from the provider object, and the verifier signature format (`"<pkce> <state>"` on sign-in, `"<pkce>"` on the callback). `tests/preview-google-sign-in.test.ts` runs them through the library's own sign-in and callback steps, so an upgrade that breaks preview sign-in fails CI. If `_handler` disappears, `convex/auth.ts` throws at load, so the deploy fails rather than the first sign-in. Production sign-in takes none of these paths.

How each override works, since the code carries no comments:

- `customFetch` sits beside `Google({...})`, not inside it: Convex Auth merges provider options with `for...in`, which skips symbol keys. It rewrites `redirect_uri` on the code exchange back to the forwarder, because Convex Auth rebuilds it from the preview's own URL and Google requires the URI it redirected to. A rejected exchange is logged with Google's error body (an error code and description, no secrets), and with whether the PKCE cookie came back: Convex Auth sends the verifier `"decoy"` when it didn't, the part of the flow the extra redirect puts at risk.
- The saved verifier signature drops `" <state>"`, because the callback computes `"<pkce>"` only.

On a preview, the OAuth `state` is fixed per deployment, not random per sign-in. Convex Auth never checked state for Google; PKCE is what ties a callback to the browser that started it, and that is unchanged.

`PREVIEW_OAUTH_CALLBACK_URL` and `PREVIEW_OAUTH_STATE` must never be set on production, or real sign-ins would go through the forwarder. `PREVIEW_OAUTH_STATE_SECRET` must never be in the preview defaults, or a preview could sign a state for any origin.
