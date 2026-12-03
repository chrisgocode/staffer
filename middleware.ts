import {
  convexAuthNextjsMiddleware,
  createRouteMatcher,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";

const isUnauthorizedPage = createRouteMatcher(["/unauthorized"]);
const isProtectedRoute = createRouteMatcher(["/student", "/admin"]);

export default convexAuthNextjsMiddleware(async (request, { convexAuth }) => {
  // Allow access to unauthorized page without authentication
  if (
    !isUnauthorizedPage(request) &&
    isProtectedRoute(request) &&
    !(await convexAuth.isAuthenticated())
  ) {
    return nextjsMiddlewareRedirect(request, "/");
  }
  return undefined;
});

export const config = {
  // The following matcher runs middleware on all routes
  // except static assets.
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
