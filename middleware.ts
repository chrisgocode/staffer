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

const ACCESS_CHECK_TIMEOUT_MS = 1500;

export default convexAuthNextjsMiddleware(async (request, { convexAuth }) => {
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
