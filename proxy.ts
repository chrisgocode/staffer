import {
  convexAuthNextjsMiddleware,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { PostHog } from "posthog-node";
import { api } from "@/convex/_generated/api";
import {
  type AccessKind,
  accessRedirect,
  resolveAccess,
  rulesFor,
} from "@/lib/access";

const ACCESS_CHECK_TIMEOUT_MS = 1500;

const posthogToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

const posthog = posthogToken
  ? new PostHog(posthogToken, {
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      flushAt: 1,
      flushInterval: 0,
    })
  : null;

export const proxy = convexAuthNextjsMiddleware(async (request, { event, convexAuth }) => {
  const { pathname } = request.nextUrl;

  if (rulesFor(pathname) === null) return undefined;

  const token = await convexAuth.getToken();
  let kind: AccessKind = "signedOut";

  if (token !== undefined) {
    try {
      const userOrNullIfTokenRejected = await convexClientWithTimeout(
        token,
      ).query(api.users.getAccess, {});

      kind = resolveAccess(userOrNullIfTokenRejected).kind;
    } catch (error) {
      console.error("Access check failed, letting the request through", error);

      if (posthog) event.waitUntil(posthog.captureExceptionImmediate(error));

      return undefined;
    }
  }

  const destination = accessRedirect(pathname, kind);

  return destination === null
    ? undefined
    : nextjsMiddlewareRedirect(request, destination);
});

function convexClientWithTimeout(token: string) {
  return new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL ?? "", {
    auth: token,
    fetch: Object.assign(
      (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.timeout(ACCESS_CHECK_TIMEOUT_MS),
        }),
      fetch,
    ),
  });
}

export const config = {
  matcher: ["/", "/admin/:path*", "/student/:path*", "/api/auth", "/api/schedule"],
};
