import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";
import { previewOriginFromState } from "./previewOAuthState";

const http = httpRouter();

auth.addHttpRoutes(http);

// Google sign-in on a PR preview: Google redirects here, to production's one
// registered preview URI, and this forwards to the preview the signed state
// names. Only production holds PREVIEW_OAUTH_STATE_SECRET, so every other
// deployment answers 400. See docs/adr/0001-preview-google-sign-in-forwarder.md.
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
		// Query unchanged, so the preview sees exactly what Google sent.
		return new Response(null, {
			status: 302,
			headers: { Location: `${origin}/api/auth/callback/google${url.search}` },
		});
	}),
});

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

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

/** Compares two secrets in time that depends on neither their content nor length. */
async function secretsMatch(provided: string, expected: string) {
	const [a, b] = await Promise.all([sha256(provided), sha256(expected)]);
	let difference = 0;
	for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
	return difference === 0;
}

/**
 * Checks the scraper's `Authorization: Bearer <HTTP_API_KEY>` header. Returns
 * the error response to send, or null when the request may proceed.
 */
async function authorizeScraper(request: Request): Promise<Response | null> {
	const apiKey = process.env.HTTP_API_KEY;
	if (!apiKey) return jsonError(500, "API key not configured");

	const authHeader = request.headers.get("Authorization");
	if (!authHeader?.startsWith("Bearer ")) {
		return jsonError(401, "Missing or invalid Authorization header");
	}
	if (!(await secretsMatch(authHeader.slice("Bearer ".length), apiKey))) {
		return jsonError(401, "Invalid API key");
	}
	return null;
}

// Upload holidays endpoint
http.route({
	path: "/calendar/uploadHolidays",
	method: "POST",
	handler: httpAction(async (ctx, request) => {
		try {
			const unauthorized = await authorizeScraper(request);
			if (unauthorized) return unauthorized;

			// Parse request body
			let body: unknown;
			try {
				body = await request.json();
			} catch {
				return new Response(
					JSON.stringify({ error: "Invalid JSON in request body" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Validate body structure
			if (body === null || typeof body !== "object") {
				return new Response(
					JSON.stringify({ error: "Request body must be an object" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			const { holidays } = body as { holidays?: unknown };

			// Validate holidays array exists
			if (holidays === undefined || holidays === null) {
				return new Response(
					JSON.stringify({ error: "Missing required field: holidays" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Validate holidays is an array
			if (!Array.isArray(holidays)) {
				return new Response(
					JSON.stringify({ error: "holidays must be an array" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Enforce maximum array length to prevent DoS
			const MAX_HOLIDAYS = 1000;
			if (holidays.length > MAX_HOLIDAYS) {
				return new Response(
					JSON.stringify({
						error: `Too many holidays. Maximum allowed: ${MAX_HOLIDAYS}`,
					}),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Validate and sanitize each holiday element
			const sanitizedHolidays: Array<{
				date: string;
				name: string;
				semester?: string;
				isMonday: boolean;
				isSubstitution?: boolean;
			}> = [];

			for (let i = 0; i < holidays.length; i++) {
				const holiday: unknown = holidays[i];

				// Validate holiday is an object
				if (!isRecord(holiday)) {
					return new Response(
						JSON.stringify({
							error: `Invalid holiday at index ${i}: must be an object`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				const holidayObj = holiday;

				// Validate required fields
				if (typeof holidayObj.date !== "string" || !holidayObj.date.trim()) {
					return new Response(
						JSON.stringify({
							error: `Invalid holiday at index ${i}: date must be a non-empty string`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				if (typeof holidayObj.name !== "string" || !holidayObj.name.trim()) {
					return new Response(
						JSON.stringify({
							error: `Invalid holiday at index ${i}: name must be a non-empty string`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				if (typeof holidayObj.isMonday !== "boolean") {
					return new Response(
						JSON.stringify({
							error: `Invalid holiday at index ${i}: isMonday must be a boolean`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				// Validate optional fields if present
				if (
					holidayObj.semester !== undefined &&
					typeof holidayObj.semester !== "string"
				) {
					return new Response(
						JSON.stringify({
							error: `Invalid holiday at index ${i}: semester must be a string if provided`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				if (
					holidayObj.isSubstitution !== undefined &&
					typeof holidayObj.isSubstitution !== "boolean"
				) {
					return new Response(
						JSON.stringify({
							error: `Invalid holiday at index ${i}: isSubstitution must be a boolean if provided`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				// Sanitize and normalize the holiday object
				const sanitized: {
					date: string;
					name: string;
					semester?: string;
					isMonday: boolean;
					isSubstitution?: boolean;
				} = {
					date: holidayObj.date.trim(),
					name: holidayObj.name.trim(),
					isMonday: holidayObj.isMonday,
				};

				if (
					holidayObj.semester !== undefined &&
					typeof holidayObj.semester === "string"
				) {
					sanitized.semester = holidayObj.semester.trim() || undefined;
				}

				if (
					holidayObj.isSubstitution !== undefined &&
					typeof holidayObj.isSubstitution === "boolean"
				) {
					sanitized.isSubstitution = holidayObj.isSubstitution;
				}

				sanitizedHolidays.push(sanitized);
			}

			// Call mutation with sanitized data
			await ctx.runMutation(internal.calendar.storeHolidays, {
				holidays: sanitizedHolidays,
			});

			return new Response(
				JSON.stringify({
					success: true,
					count: sanitizedHolidays.length,
				}),
				{
					status: 200,
					headers: { "Content-Type": "application/json" },
				},
			);
		} catch (error) {
			// Handle internal server errors
			return new Response(
				JSON.stringify({
					error: "Internal server error",
					message: error instanceof Error ? error.message : "Unknown error",
				}),
				{
					status: 500,
					headers: { "Content-Type": "application/json" },
				},
			);
		}
	}),
});

// Upload semesters endpoint
http.route({
	path: "/calendar/uploadSemesters",
	method: "POST",
	handler: httpAction(async (ctx, request) => {
		try {
			const unauthorized = await authorizeScraper(request);
			if (unauthorized) return unauthorized;

			// Parse request body
			let body: unknown;
			try {
				body = await request.json();
			} catch {
				return new Response(
					JSON.stringify({ error: "Invalid JSON in request body" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Validate body structure
			if (body === null || typeof body !== "object") {
				return new Response(
					JSON.stringify({ error: "Request body must be an object" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			const { semesters } = body as { semesters?: unknown };

			// Validate semesters array exists
			if (semesters === undefined || semesters === null) {
				return new Response(
					JSON.stringify({ error: "Missing required field: semesters" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Validate semesters is an array
			if (!Array.isArray(semesters)) {
				return new Response(
					JSON.stringify({ error: "semesters must be an array" }),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Enforce maximum array length to prevent DoS
			const MAX_SEMESTERS = 100;
			if (semesters.length > MAX_SEMESTERS) {
				return new Response(
					JSON.stringify({
						error: `Too many semesters. Maximum allowed: ${MAX_SEMESTERS}`,
					}),
					{
						status: 400,
						headers: { "Content-Type": "application/json" },
					},
				);
			}

			// Validate and sanitize each semester element
			const sanitizedSemesters: Array<{
				semester: string;
				startDate: string;
				endDate: string;
			}> = [];

			for (let i = 0; i < semesters.length; i++) {
				const semester: unknown = semesters[i];

				// Validate semester is an object
				if (!isRecord(semester)) {
					return new Response(
						JSON.stringify({
							error: `Invalid semester at index ${i}: must be an object`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				const semesterObj = semester;

				// Validate required fields
				if (
					typeof semesterObj.semester !== "string" ||
					!semesterObj.semester.trim()
				) {
					return new Response(
						JSON.stringify({
							error: `Invalid semester at index ${i}: semester must be a non-empty string`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				if (
					typeof semesterObj.startDate !== "string" ||
					!semesterObj.startDate.trim()
				) {
					return new Response(
						JSON.stringify({
							error: `Invalid semester at index ${i}: startDate must be a non-empty string`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				if (
					typeof semesterObj.endDate !== "string" ||
					!semesterObj.endDate.trim()
				) {
					return new Response(
						JSON.stringify({
							error: `Invalid semester at index ${i}: endDate must be a non-empty string`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				// Validate date formats (YYYY-MM-DD)
				const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
				if (!dateRegex.test(semesterObj.startDate.trim())) {
					return new Response(
						JSON.stringify({
							error: `Invalid semester at index ${i}: startDate must be in YYYY-MM-DD format`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				if (!dateRegex.test(semesterObj.endDate.trim())) {
					return new Response(
						JSON.stringify({
							error: `Invalid semester at index ${i}: endDate must be in YYYY-MM-DD format`,
						}),
						{
							status: 400,
							headers: { "Content-Type": "application/json" },
						},
					);
				}

				// Sanitize and normalize the semester object
				sanitizedSemesters.push({
					semester: semesterObj.semester.trim(),
					startDate: semesterObj.startDate.trim(),
					endDate: semesterObj.endDate.trim(),
				});
			}

			// Call mutation with sanitized data
			await ctx.runMutation(internal.calendar.storeSemesters, {
				semesters: sanitizedSemesters,
			});

			return new Response(
				JSON.stringify({
					success: true,
					count: sanitizedSemesters.length,
				}),
				{
					status: 200,
					headers: { "Content-Type": "application/json" },
				},
			);
		} catch (error) {
			// Handle internal server errors
			return new Response(
				JSON.stringify({
					error: "Internal server error",
					message: error instanceof Error ? error.message : "Unknown error",
				}),
				{
					status: 500,
					headers: { "Content-Type": "application/json" },
				},
			);
		}
	}),
});

// Calendar ICS feed endpoint - matches any path starting with /calendar/
http.route({
	pathPrefix: "/calendar/",
	method: "GET",
	handler: httpAction(async (ctx, request) => {
		// Extract token from URL path
		const url = new URL(request.url);
		const pathMatch = url.pathname.match(/\/calendar\/([^/.]+)\.ics$/);

		if (!pathMatch || !pathMatch[1]) {
			return new Response("Invalid calendar URL", { status: 404 });
		}

		const token = pathMatch[1];

		// Fetch scheduled events and shifts for this token
		const items = await ctx.runQuery(
			internal.calendar.getScheduledEventsForToken,
			{ token },
		);

		// Fetch holidays (including recess days) and substitution days covering
		// every shift's whole semester, so past closures keep their EXDATEs, plus
		// the next 6 months for shifts without semester dates.
		const now = new Date();
		const sixMonthsLater = new Date(now);
		sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);
		const coveredDates = [
			now.toISOString().split("T")[0],
			sixMonthsLater.toISOString().split("T")[0],
			...items.flatMap((item) =>
				item.type === "shift"
					? [item.semesterStartDate, item.semesterEndDate]
					: [],
			),
		]
			.filter((date) => date !== undefined)
			.toSorted();

		const holidays = await ctx.runQuery(internal.calendar.getHolidaysInRange, {
			startDate: coveredDates[0],
			endDate: coveredDates[coveredDates.length - 1],
		});

		// Generate ICS file content
		const icsContent = generateICS(items, holidays);

		return new Response(icsContent, {
			status: 200,
			headers: {
				"Content-Type": "text/calendar; charset=utf-8",
				"Content-Disposition": 'inline; filename="calendar.ics"',
				"Cache-Control": "no-cache, no-store, must-revalidate, max-age=0",
				Pragma: "no-cache",
				Expires: "0",
			},
		});
	}),
});

// Helper function to generate ICS content
// Convert JavaScript day (0=Sunday) to our dayOfWeek (0=Monday)
function jsDayToOurDay(jsDay: number) {
	return (jsDay + 6) % 7;
}

function generateICS(
	items: Array<
		| {
				type: "event";
				signupId: string;
				eventTitle: string;
				eventDescription?: string;
				eventLocation: string;
				eventDate: string;
				eventStartTime: string;
				eventEndTime: string;
				timeslots: Array<{ startTime: string; endTime: string }>;
				eventUpdatedAt: number;
		  }
		| {
				type: "shift";
				shiftId: string;
				scheduleId: string;
				semester: string;
				dayOfWeek: number;
				startTime: string;
				endTime: string;
				scheduleCreatedAt: number;
				semesterStartDate?: string;
				semesterEndDate?: string;
		  }
	>,
	holidays: Array<{ date: string; name: string; isSubstitution: boolean }>,
): string {
	const lines: string[] = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//NC Events//Calendar Feed//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		"X-WR-CALNAME:NC Event Shifts",
		"X-WR-TIMEZONE:America/New_York",
		"REFRESH-INTERVAL;VALUE=DURATION:PT1H",
		"X-PUBLISHED-TTL:PT1H",
		"BEGIN:VTIMEZONE",
		"TZID:America/New_York",
		"BEGIN:DAYLIGHT",
		"TZOFFSETFROM:-0500",
		"TZOFFSETTO:-0400",
		"TZNAME:EDT",
		"DTSTART:19700308T020000",
		"RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
		"END:DAYLIGHT",
		"BEGIN:STANDARD",
		"TZOFFSETFROM:-0400",
		"TZOFFSETTO:-0500",
		"TZNAME:EST",
		"DTSTART:19701101T020000",
		"RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
		"END:STANDARD",
		"END:VTIMEZONE",
	];


	const mondayShifts: Array<{
		shiftId: string;
		scheduleId: string;
		semester: string;
		startTime: string;
		endTime: string;
		scheduleCreatedAt: number;
		semesterStartDate?: string;
		semesterEndDate?: string;
	}> = [];

	for (const item of items) {
		if (item.type === "event") {
			// Handle one-time event signups
			for (const timeslot of item.timeslots) {
				const startDateTime = `${item.eventDate}T${timeslot.startTime}:00`;
				const endDateTime = `${item.eventDate}T${timeslot.endTime}:00`;

				const dtstart = formatICSDateTime(startDateTime);
				const dtend = formatICSDateTime(endDateTime);
				const dtstamp = formatICSUtc(item.eventUpdatedAt);

				lines.push("BEGIN:VEVENT");
				lines.push(`UID:${item.signupId}-${timeslot.startTime}@nc-events`);
				lines.push(`DTSTAMP:${dtstamp}`);
				lines.push(`DTSTART;TZID=America/New_York:${dtstart}`);
				lines.push(`DTEND;TZID=America/New_York:${dtend}`);
				lines.push(`SUMMARY:${escapeICSText(item.eventTitle)}`);
				lines.push(`LOCATION:${escapeICSText(item.eventLocation)}`);

				if (item.eventDescription) {
					lines.push(`DESCRIPTION:${escapeICSText(item.eventDescription)}`);
				}

				lines.push("STATUS:CONFIRMED");
				lines.push("END:VEVENT");
			}
		} else if (item.type === "shift") {
			// Handle recurring weekly shifts
			const dayNames = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
			const icsDay = dayNames[item.dayOfWeek];

			// Calculate first occurrence date
			// Use semester start date if available, otherwise fall back to schedule creation time
			const scheduleStartDate = item.semesterStartDate
				? parseISODateLocal(item.semesterStartDate)
				: new Date(item.scheduleCreatedAt);
			const currentDay = scheduleStartDate.getDay();
			const currentDayOur = jsDayToOurDay(currentDay);
			let daysToAdd = (item.dayOfWeek - currentDayOur + 7) % 7;
			// When using semester start date, don't check time-of-day (it's midnight)
			// Only check time for legacy fallback (scheduleCreatedAt)
			if (daysToAdd === 0 && !item.semesterStartDate) {
				// Check if we've passed the time today
				const [hours, minutes] = item.startTime.split(":").map(Number);
				const shiftTime = hours * 60 + minutes;
				const nowTime =
					scheduleStartDate.getHours() * 60 + scheduleStartDate.getMinutes();
				if (nowTime > shiftTime) {
					daysToAdd = 7;
				}
			}

			const firstOccurrence = new Date(scheduleStartDate);
			firstOccurrence.setDate(firstOccurrence.getDate() + daysToAdd);

			// Format first occurrence date
			const year = firstOccurrence.getFullYear();
			const month = String(firstOccurrence.getMonth() + 1).padStart(2, "0");
			const day = String(firstOccurrence.getDate()).padStart(2, "0");
			const [startHours, startMinutes] = item.startTime.split(":").map(Number);
			const [endHours, endMinutes] = item.endTime.split(":").map(Number);

			// Create proper ISO date strings for formatICSDateTime
			const startDateTime = `${year}-${month}-${day}T${String(startHours).padStart(2, "0")}:${String(startMinutes).padStart(2, "0")}:00`;
			const endDateTime = `${year}-${month}-${day}T${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}:00`;

			const dtstart = formatICSDateTime(startDateTime);
			const dtend = formatICSDateTime(endDateTime);
			const dtstamp = formatICSUtc(Date.now());

			// Calculate end date: use semester end date if available, otherwise fall back to 16 weeks
			let lastDay: string;
			if (item.semesterEndDate) {
				lastDay = item.semesterEndDate;
			} else {
				const endDate = new Date(firstOccurrence);
				endDate.setDate(endDate.getDate() + 16 * 7);
				lastDay = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;
			}
			// RFC 5545: with a TZID DTSTART, UNTIL must be a UTC date-time. A bare
			// date reads as midnight in some clients and drops the last day's shift.
			const endDateStr = endOfNewYorkDayUtc(lastDay);

			// filter holidays to only those within this shift's semester window
			const semesterStart = item.semesterStartDate
				? parseISODateLocal(item.semesterStartDate)
				: null;
			const semesterEnd = item.semesterEndDate
				? parseISODateLocal(item.semesterEndDate)
				: null;
			const relevantHolidays = holidays.filter((h) => {
				const d = parseISODateLocal(h.date);
				if (semesterStart && d < semesterStart) return false;
				if (semesterEnd && d > semesterEnd) return false;
				return true;
			});

			lines.push("BEGIN:VEVENT");
			lines.push(`UID:${item.shiftId}@nc-events-shift`);
			lines.push(`DTSTAMP:${dtstamp}`);
			lines.push(`DTSTART;TZID=America/New_York:${dtstart}`);
			lines.push(`DTEND;TZID=America/New_York:${dtend}`);

			// Exclude recurring shifts on:
			// - closure dates (holidays + recess days) matching the shift weekday
			// - substitution dates matching the shift weekday (normal schedule suppressed)
			const relevantExdateHolidays = relevantHolidays.filter((h) => {
				const holidayDayOur = jsDayToOurDay(parseISODateLocal(h.date).getDay());
				// Always only exclude events that would occur on that weekday
				if (holidayDayOur !== item.dayOfWeek) return false;
				// For closures: exclude the shift occurrence on that date
				// For substitutions: also exclude the normal schedule on that date
				return true;
			});
			if (relevantExdateHolidays.length > 0) {
				const exdates = relevantExdateHolidays
					.map((holiday) => {
						const [hours, minutes] = item.startTime.split(":").map(Number);
						return formatICSDateTime(
							`${holiday.date}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`,
						);
					})
					.join(",");
				lines.push(`EXDATE;TZID=America/New_York:${exdates}`);
			}

			lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${icsDay};UNTIL=${endDateStr}`);
			lines.push(`SUMMARY:${escapeICSText(`Staff Shift - ${item.semester}`)}`);
			lines.push(
				`DESCRIPTION:${escapeICSText(`Weekly staff shift for ${item.semester}`)}`,
			);
			lines.push("STATUS:CONFIRMED");
			lines.push("END:VEVENT");

			// Store Monday shifts for creating Tuesday replacement events
			if (item.dayOfWeek === 0) {
				mondayShifts.push({
					shiftId: item.shiftId,
					scheduleId: item.scheduleId,
					semester: item.semester,
					startTime: item.startTime,
					endTime: item.endTime,
					scheduleCreatedAt: item.scheduleCreatedAt,
					semesterStartDate: item.semesterStartDate,
					semesterEndDate: item.semesterEndDate,
				});
			}
		}
	}

	// Create one-time events for substitution days (e.g. "Substitute a Monday schedule of classes")
	const substitutionDays = holidays.filter((h) => h.isSubstitution);
	for (const substitution of substitutionDays) {
		const substitutionDate = parseISODateLocal(substitution.date);

		for (const shift of mondayShifts) {
			// Only create substitution event if it falls within the shift's semester window
			const shiftSemesterStart = shift.semesterStartDate
				? parseISODateLocal(shift.semesterStartDate)
				: null;
			const shiftSemesterEnd = shift.semesterEndDate
				? parseISODateLocal(shift.semesterEndDate)
				: null;

			if (shiftSemesterStart && substitutionDate < shiftSemesterStart) continue;
			if (shiftSemesterEnd && substitutionDate > shiftSemesterEnd) continue;

			const [hours, minutes] = shift.startTime.split(":").map(Number);
			const [endHours, endMinutes] = shift.endTime.split(":").map(Number);

			const year = substitutionDate.getFullYear();
			const month = String(substitutionDate.getMonth() + 1).padStart(2, "0");
			const day = String(substitutionDate.getDate()).padStart(2, "0");
			const startDateTime = `${year}-${month}-${day}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`;
			const endDateTime = `${year}-${month}-${day}T${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}:00`;

			const dtstart = formatICSDateTime(startDateTime);
			const dtend = formatICSDateTime(endDateTime);
			const dtstamp = formatICSUtc(Date.now());

			lines.push("BEGIN:VEVENT");
			lines.push(
				`UID:${shift.shiftId}-${substitution.date}@nc-events-shift-substitution`,
			);
			lines.push(`DTSTAMP:${dtstamp}`);
			lines.push(`DTSTART;TZID=America/New_York:${dtstart}`);
			lines.push(`DTEND;TZID=America/New_York:${dtend}`);
			lines.push(
				`SUMMARY:${escapeICSText(`Staff Shift - ${shift.semester} (Monday Schedule)`)}`,
			);
			lines.push(
				`DESCRIPTION:${escapeICSText(`Monday schedule moved due to ${substitution.name}`)}`,
			);
			lines.push("STATUS:CONFIRMED");
			lines.push("END:VEVENT");
		}
	}

	lines.push("END:VCALENDAR");

	return lines.map(foldICSLine).join("\r\n");
}

// Format datetime string to ICS format (YYYYMMDDTHHMMSS) in local time
function formatICSDateTime(dateTimeString: string): string {
	const date = new Date(dateTimeString);
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	const hours = String(date.getHours()).padStart(2, "0");
	const minutes = String(date.getMinutes()).padStart(2, "0");
	const seconds = String(date.getSeconds()).padStart(2, "0");
	return `${year}${month}${day}T${hours}${minutes}${seconds}`;
}

// RFC 5545 §3.1: lines longer than 75 octets continue on the next line after
// CRLF and a space. Splits fall between characters, never inside a UTF-8
// sequence.
function foldICSLine(line: string): string {
	const encoder = new TextEncoder();
	const parts: string[] = [];
	let current = "";
	let currentOctets = 0;
	for (const char of line) {
		const octets = encoder.encode(char).length;
		// Continuation lines spend one octet on their leading space.
		const limit = parts.length === 0 ? 75 : 74;
		if (currentOctets + octets > limit) {
			parts.push(current);
			current = "";
			currentOctets = 0;
		}
		current += char;
		currentOctets += octets;
	}
	parts.push(current);
	return parts.join("\r\n ");
}

// A moment as an ICS UTC date-time (YYYYMMDDTHHMMSSZ). DTSTAMP must be UTC.
function formatICSUtc(epochMs: number): string {
	return `${new Date(epochMs).toISOString().slice(0, 19).replaceAll(/[-:]/g, "")}Z`;
}

// The last second of a New York calendar day (YYYY-MM-DD), as an ICS UTC
// date-time (YYYYMMDDTHHMMSSZ).
function endOfNewYorkDayUtc(dateStr: string): string {
	const [year, month, day] = dateStr.split("-").map(Number);
	const wallClock = Date.UTC(year, month - 1, day, 23, 59, 59);
	const offsetName = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		timeZoneName: "shortOffset",
	})
		.formatToParts(new Date(wallClock))
		.find((part) => part.type === "timeZoneName")?.value;
	const offset = /^GMT([+-]\d+)$/.exec(offsetName ?? "");
	if (!offset) throw new Error(`Unexpected New York offset: ${offsetName}`);
	const utc = new Date(wallClock - Number(offset[1]) * 60 * 60 * 1000);
	return `${utc.toISOString().slice(0, 19).replaceAll(/[-:]/g, "")}Z`;
}

// Parse ISO date-only string (YYYY-MM-DD) into a local Date
// Avoids UTC parsing quirks of new Date("YYYY-MM-DD")
function parseISODateLocal(dateStr: string): Date {
	const [year, month, day] = dateStr.split("-").map(Number);
	return new Date(year, month - 1, day);
}

// Escape special characters in ICS text fields. Every line break (CRLF, CR,
// or LF) becomes an escaped \n: a raw CR would start a new property line in
// many calendar clients.
function escapeICSText(text: string): string {
	return text
		.replace(/\r\n?/g, "\n")
		.replace(/\\/g, "\\\\")
		.replace(/;/g, "\\;")
		.replace(/,/g, "\\,")
		.replace(/\n/g, "\\n");
}

export default http;
