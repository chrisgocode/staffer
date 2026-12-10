import {
  convexAuthNextjsMiddleware,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import {
  type AccessKind,
  accessRedirect,
  resolveAccess,
  rulesFor,
} from "@/lib/access";

/** Past this, let the request through; Convex functions still enforce access. */
const ACCESS_CHECK_TIMEOUT_MS = 1500;

export default convexAuthNextjsMiddleware(async (request, { convexAuth }) => {
  const { pathname } = request.nextUrl;

  if (rulesFor(pathname) === null) return undefined;

  // No token means signed out: decide that from the cookie, without Convex.
  const token = await convexAuth.getToken();
  let kind: AccessKind = "signedOut";

  if (token !== undefined) {
    try {
      // `fetchQuery` takes no abort signal, so use the client it wraps with a
      // timeout on its fetch. Both run on the Cloudflare Workers runtime.
      const client = new ConvexHttpClient(
        process.env.NEXT_PUBLIC_CONVEX_URL ?? "",
        {
          auth: token,
          fetch: Object.assign(
            (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
              fetch(input, {
                ...init,
                signal: AbortSignal.timeout(ACCESS_CHECK_TIMEOUT_MS),
              }),
            fetch,
          ),
        },
      );

      // A token Convex rejects makes this return null, which is signed out.
      kind = resolveAccess(await client.query(api.users.getAccess, {})).kind;
    } catch (error) {
      // Fail open: every Convex query and mutation checks access itself.
      console.error("Access check failed, letting the request through", error);

      return undefined;
    }
  }

  const destination = accessRedirect(pathname, kind);

  return destination === null
    ? undefined
    : nextjsMiddlewareRedirect(request, destination);
});

export const config = {
  // Only the pages with access rules, plus Convex Auth's sign-in/out proxy.
  // Everything else (static assets, _next, /unauthorized) skips the middleware.
  matcher: ["/", "/admin/:path*", "/student/:path*", "/api/auth"],
};
