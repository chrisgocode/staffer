import { describe, expect, mock, test } from "bun:test";
import { NextRequest } from "next/server";

// The matcher ships in Convex Auth's Next.js server entry, which refuses to
// load outside a React Server environment.
void mock.module("server-only", () => ({}));

const { isProtectedRoute } = await import("../lib/protected-routes");

function matches(pathname: string) {
	return isProtectedRoute(new NextRequest(new URL(pathname, "https://portal.test")));
}

describe("protected routes", () => {
	test("every student and admin page needs a signed-in user", () => {
		for (const pathname of [
			"/student",
			"/student/settings",
			"/student/schedule",
			"/admin",
			"/admin/settings",
			"/admin/schedule",
			"/admin/event/abc123",
		]) {
			expect([pathname, matches(pathname)]).toEqual([pathname, true]);
		}
	});

	test("the landing and unauthorized pages stay public", () => {
		for (const pathname of ["/", "/unauthorized", "/students-guide"]) {
			expect([pathname, matches(pathname)]).toEqual([pathname, false]);
		}
	});
});
