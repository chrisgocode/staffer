import { createRouteMatcher } from "@convex-dev/auth/nextjs/server";

/** Pages that send signed-out visitors back to the landing page. */
export const isProtectedRoute = createRouteMatcher([
	"/student",
	"/student/(.*)",
	"/admin",
	"/admin/(.*)",
]);
