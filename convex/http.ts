import { type FunctionReturnType, httpRouter } from "convex/server";
import { z } from "zod";
import { internal } from "./_generated/api";
import { type ActionCtx, httpAction } from "./_generated/server";
import { auth } from "./auth";
import { reportError } from "./errorTracking";
import { generateICS } from "./icsFeed";
import { previewOriginFromState } from "./previewOAuthState";

const http = httpRouter();

auth.addHttpRoutes(http);

http.route({
	path: "/api/preview-oauth/callback/google",
	method: "GET",
	handler: httpAction(async (_ctx, request) => {
		const url = new URL(request.url);

		const origin = await previewOriginFromState(
			process.env.PREVIEW_OAUTH_STATE_SECRET,
			url.searchParams.get("state"),
		);

		if (origin === null) return new Response("Invalid state", { status: 400 });

		return new Response(null, {
			status: 302,
			headers: { Location: `${origin}/api/auth/callback/google${url.search}` },
		});
	}),
});

async function sha256(value: string) {
	return new Uint8Array(
		await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
	);
}

function jsonError(status: number, error: string) {
	return new Response(JSON.stringify({ error }), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

async function secretsMatchInConstantTime(
	provided: string,
	expected: string,
) {
	const [a, b] = await Promise.all([sha256(provided), sha256(expected)]);
	let difference = 0;

	for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];

	return difference === 0;
}

async function scraperAuthorizationFailure(
	request: Request,
): Promise<Response | null> {
	const apiKey = process.env.HTTP_API_KEY;

	if (!apiKey) return jsonError(500, "API key not configured");

	const authHeader = request.headers.get("Authorization");

	if (!authHeader?.startsWith("Bearer ")) {
		return jsonError(401, "Missing or invalid Authorization header");
	}

	const providedKey = authHeader.slice("Bearer ".length);

	if (!(await secretsMatchInConstantTime(providedKey, apiKey))) {
		return jsonError(401, "Invalid API key");
	}

	return null;
}

const nonEmptyString = z.string().trim().min(1);

const isoDate = z
	.string()
	.trim()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "must be in YYYY-MM-DD format");

const holidayUpload = z.object({
	holidays: z
		.array(
			z.object({
				date: nonEmptyString,
				name: nonEmptyString,
				isMonday: z.boolean(),
				semester: z
					.string()
					.trim()
					.optional()
					.transform((semester) => semester || undefined),
				isSubstitution: z.boolean().optional(),
			}),
		)
		.max(1000),
});

const semesterUpload = z.object({
	semesters: z
		.array(
			z.object({
				semester: nonEmptyString,
				startDate: isoDate,
				endDate: isoDate,
			}),
		)
		.max(100),
});

async function readUpload<T>(
	request: Request,
	schema: z.ZodType<T>,
): Promise<{ upload: T } | { rejection: Response }> {
	let body: unknown;

	try {
		body = await request.json();
	} catch {
		return { rejection: jsonError(400, "Invalid JSON in request body") };
	}

	const parsed = schema.safeParse(body);

	return parsed.success
		? { upload: parsed.data }
		: { rejection: jsonError(400, z.prettifyError(parsed.error)) };
}

async function internalError(ctx: ActionCtx, cause: unknown) {
	await reportError(ctx, cause);

	return new Response(
		JSON.stringify({
			error: "Internal server error",
			message: cause instanceof Error ? cause.message : "Unknown error",
		}),
		{ status: 500, headers: { "Content-Type": "application/json" } },
	);
}

function uploaded(count: number) {
	return new Response(JSON.stringify({ success: true, count }), {
		status: 200,
		headers: { "Content-Type": "application/json" },
	});
}

http.route({
	path: "/calendar/uploadHolidays",
	method: "POST",
	handler: httpAction(async (ctx, request) => {
		try {
			const unauthorized = await scraperAuthorizationFailure(request);

			if (unauthorized) return unauthorized;

			const result = await readUpload(request, holidayUpload);

			if ("rejection" in result) return result.rejection;

			const { holidays } = result.upload;

			await ctx.runMutation(internal.calendar.storeHolidays, { holidays });

			return uploaded(holidays.length);
		} catch (cause) {
			return await internalError(ctx, cause);
		}
	}),
});

http.route({
	path: "/calendar/uploadSemesters",
	method: "POST",
	handler: httpAction(async (ctx, request) => {
		try {
			const unauthorized = await scraperAuthorizationFailure(request);

			if (unauthorized) return unauthorized;

			const result = await readUpload(request, semesterUpload);

			if ("rejection" in result) return result.rejection;

			const { semesters } = result.upload;

			await ctx.runMutation(internal.calendar.storeSemesters, { semesters });

			return uploaded(semesters.length);
		} catch (cause) {
			return await internalError(ctx, cause);
		}
	}),
});

const FEED_TOKEN_PATH = /\/calendar\/([^/.]+)\.ics$/;

const MONTHS_OF_UPCOMING_HOLIDAYS = 6;

http.route({
	pathPrefix: "/calendar/",
	method: "GET",
	handler: httpAction(async (ctx, request) => {
		const token = FEED_TOKEN_PATH.exec(new URL(request.url).pathname)?.[1];

		if (!token) return new Response("Invalid calendar URL", { status: 404 });

		try {
			return await calendarFeed(ctx, token, request.headers.get("User-Agent"));
		} catch (cause) {
			await reportError(ctx, cause);
			throw cause;
		}
	}),
});

async function calendarFeed(ctx: ActionCtx, token: string, userAgent: string | null) {
	const items = await ctx.runQuery(
		internal.calendar.getScheduledEventsForToken,
		{ token },
	);

	await ctx.runMutation(internal.calendar.recordFeedFetch, { token, userAgent });

	const holidays = await ctx.runQuery(
		internal.calendar.getHolidaysInRange,
		holidayRangeCovering(items),
	);

	return new Response(generateICS(items, holidays), {
		status: 200,
		headers: {
			"Content-Type": "text/calendar; charset=utf-8",
			"Content-Disposition": 'inline; filename="calendar.ics"',
			"Cache-Control": "no-cache, no-store, must-revalidate, max-age=0",
			Pragma: "no-cache",
			Expires: "0",
		},
	});
}

function holidayRangeCovering(
	items: FunctionReturnType<typeof internal.calendar.getScheduledEventsForToken>,
) {
	const now = new Date();
	const upcomingHorizon = new Date(now);
	upcomingHorizon.setMonth(upcomingHorizon.getMonth() + MONTHS_OF_UPCOMING_HOLIDAYS);

	const wholeSemesterDates = items.flatMap((item) =>
		item.type === "shift" ? [item.semesterStartDate, item.semesterEndDate] : [],
	);

	const coveredDates = [
		now.toISOString().split("T")[0],
		upcomingHorizon.toISOString().split("T")[0],
		...wholeSemesterDates,
	]
		.filter((date) => date !== undefined)
		.toSorted();

	return {
		startDate: coveredDates[0],
		endDate: coveredDates[coveredDates.length - 1],
	};
}

export default http;
