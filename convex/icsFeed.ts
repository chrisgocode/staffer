import { type FunctionReturnType } from "convex/server";
import { type internal } from "./_generated/api";

type FeedItem = FunctionReturnType<
	typeof internal.calendar.getScheduledEventsForToken
>[number];

type EventSignup = Extract<FeedItem, { type: "event" }>;

type WeeklyShift = Extract<FeedItem, { type: "shift" }>;

type Holiday = FunctionReturnType<
	typeof internal.calendar.getHolidaysInRange
>[number];

const NEW_YORK = "America/New_York";

const ICS_WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

const MONDAY = 0;

const DAYS_PER_WEEK = 7;

const WEEKS_IN_SEMESTER_WITHOUT_END_DATE = 16;

const MAX_LINE_OCTETS = 75;

const CONTINUATION_PREFIX = " ";

const CALENDAR_HEADER = [
	"BEGIN:VCALENDAR",
	"VERSION:2.0",
	"PRODID:-//NC Events//Calendar Feed//EN",
	"CALSCALE:GREGORIAN",
	"METHOD:PUBLISH",
	"X-WR-CALNAME:NC Event Shifts",
	`X-WR-TIMEZONE:${NEW_YORK}`,
	"REFRESH-INTERVAL;VALUE=DURATION:PT1H",
	"X-PUBLISHED-TTL:PT1H",
	"BEGIN:VTIMEZONE",
	`TZID:${NEW_YORK}`,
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

export function generateICS(items: FeedItem[], holidays: Holiday[]): string {
	const weeklyShifts = items.filter((item) => item.type === "shift");

	const lines = [
		...CALENDAR_HEADER,
		...items.flatMap((item) => {
			if (item.type === "event") return eventSignupVEvents(item);

			if (item.type === "shift") return weeklyShiftVEvent(item, holidays);

			return confirmedVEvent([
				`UID:${item.requestId}@nc-events-coverage`,
				`DTSTAMP:${formatICSUtc(item.updatedAt)}`,
				...newYorkTimeRange(item.date, item),
				"SUMMARY:Staff Shift - Coverage",
				"LOCATION:Newbury Center",
			]);
		}),
		...substitutionDayVEvents(weeklyShifts, holidays),
		"END:VCALENDAR",
	];

	return lines.map(foldICSLine).join("\r\n");
}

function eventSignupVEvents(signup: EventSignup): string[] {
	return signup.timeslots.flatMap((timeslot) =>
		confirmedVEvent([
			`UID:${signup.signupId}-${timeslot.startTime}@nc-events`,
			`DTSTAMP:${formatICSUtc(signup.eventUpdatedAt)}`,
			...newYorkTimeRange(signup.eventDate, timeslot),
			`SUMMARY:${escapeICSText(signup.eventTitle)}`,
			`LOCATION:${escapeICSText(signup.eventLocation)}`,
			...(signup.eventDescription
				? [`DESCRIPTION:${escapeICSText(signup.eventDescription)}`]
				: []),
		]),
	);
}

function weeklyShiftVEvent(shift: WeeklyShift, holidays: Holiday[]): string[] {
	const firstShiftDate = firstOccurrence(shift);

	const lastDay =
		shift.semesterEndDate ??
		isoDateOf(
			addDays(
				firstShiftDate,
				WEEKS_IN_SEMESTER_WITHOUT_END_DATE * DAYS_PER_WEEK,
			),
		);

	const skippedDates = [...new Set([...holidays.map((holiday) => holiday.date), ...shift.coveredDates])].filter((date) => {
		const holidayDate = parseISODateLocal(date);

		return (
			isWithinSemester(holidayDate, shift) &&
			mondayBasedWeekday(holidayDate) === shift.dayOfWeek
		);
	});

	return confirmedVEvent([
		`UID:${shift.shiftId}@nc-events-shift`,
		`DTSTAMP:${formatICSUtc(Date.now())}`,
		...newYorkTimeRange(isoDateOf(firstShiftDate), shift),
		...(skippedDates.length > 0
			? [
					`EXDATE;TZID=${NEW_YORK}:${skippedDates
						.map((date) => newYorkDateTime(date, shift.startTime))
						.join(",")}`,
				]
			: []),
		`RRULE:FREQ=WEEKLY;BYDAY=${ICS_WEEKDAYS[shift.dayOfWeek]};UNTIL=${endOfNewYorkDayUtc(lastDay)}`,
		`SUMMARY:${escapeICSText(`Staff Shift - ${shift.semester}`)}`,
		`DESCRIPTION:${escapeICSText(`Weekly staff shift for ${shift.semester}`)}`,
	]);
}

function substitutionDayVEvents(
	weeklyShifts: WeeklyShift[],
	holidays: Holiday[],
): string[] {
	const mondayShifts = weeklyShifts.filter(
		(shift) => shift.dayOfWeek === MONDAY,
	);

	return holidays
		.filter((holiday) => holiday.isSubstitution)
		.flatMap((substitution) =>
			mondayShifts
				.filter((shift) =>
					!shift.coveredDates.includes(substitution.date) && isWithinSemester(parseISODateLocal(substitution.date), shift),
				)
				.flatMap((shift) =>
					confirmedVEvent([
						`UID:${shift.shiftId}-${substitution.date}@nc-events-shift-substitution`,
						`DTSTAMP:${formatICSUtc(Date.now())}`,
						...newYorkTimeRange(substitution.date, shift),
						`SUMMARY:${escapeICSText(`Staff Shift - ${shift.semester} (Monday Schedule)`)}`,
						`DESCRIPTION:${escapeICSText(`Monday schedule moved due to ${substitution.name}`)}`,
					]),
				),
		);
}

function confirmedVEvent(properties: string[]): string[] {
	return ["BEGIN:VEVENT", ...properties, "STATUS:CONFIRMED", "END:VEVENT"];
}

function newYorkTimeRange(
	isoDate: string,
	{ startTime, endTime }: { startTime: string; endTime: string },
): string[] {
	return [
		`DTSTART;TZID=${NEW_YORK}:${newYorkDateTime(isoDate, startTime)}`,
		`DTEND;TZID=${NEW_YORK}:${newYorkDateTime(isoDate, endTime)}`,
	];
}

function firstOccurrence(shift: WeeklyShift): Date {
	const scheduleStart = shift.semesterStartDate
		? parseISODateLocal(shift.semesterStartDate)
		: new Date(shift.scheduleCreatedAt);

	const daysUntilShiftWeekday =
		(shift.dayOfWeek - mondayBasedWeekday(scheduleStart) + DAYS_PER_WEEK) %
		DAYS_PER_WEEK;

	const createdAfterThatDaysShiftStarted =
		!shift.semesterStartDate &&
		minutesIntoDay(scheduleStart) > minutesOfTime(shift.startTime);

	const startsNextWeek =
		daysUntilShiftWeekday === 0 && createdAfterThatDaysShiftStarted;

	return addDays(
		scheduleStart,
		startsNextWeek ? DAYS_PER_WEEK : daysUntilShiftWeekday,
	);
}

function addDays(date: Date, days: number): Date {
	const shifted = new Date(date);
	shifted.setDate(shifted.getDate() + days);

	return shifted;
}

function mondayBasedWeekday(date: Date): number {
	return (date.getDay() + 6) % DAYS_PER_WEEK;
}

function minutesIntoDay(date: Date): number {
	return date.getHours() * 60 + date.getMinutes();
}

function minutesOfTime(time: string): number {
	const [hours, minutes] = time.split(":").map(Number);

	return hours * 60 + minutes;
}

function isWithinSemester(
	date: Date,
	{ semesterStartDate, semesterEndDate }: WeeklyShift,
): boolean {
	const startsLater =
		semesterStartDate !== undefined && date < parseISODateLocal(semesterStartDate);

	const endedEarlier =
		semesterEndDate !== undefined && date > parseISODateLocal(semesterEndDate);

	return !startsLater && !endedEarlier;
}

function newYorkDateTime(isoDate: string, time: string): string {
	const [hours, minutes] = time.split(":").map(Number);
	const paddedTime = `${twoDigits(hours)}:${twoDigits(minutes)}`;

	return formatICSDateTime(new Date(`${isoDate}T${paddedTime}:00`));
}

function formatICSDateTime(date: Date): string {
	return `${isoDateOf(date).replaceAll("-", "")}T${twoDigits(date.getHours())}${twoDigits(date.getMinutes())}${twoDigits(date.getSeconds())}`;
}

function isoDateOf(date: Date): string {
	return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

function twoDigits(value: number): string {
	return String(value).padStart(2, "0");
}

function foldICSLine(line: string): string {
	const encoder = new TextEncoder();
	const parts: string[] = [];
	let current = "";
	let currentOctets = 0;

	for (const char of line) {
		const octets = encoder.encode(char).length;

		const limit =
			parts.length === 0
				? MAX_LINE_OCTETS
				: MAX_LINE_OCTETS - CONTINUATION_PREFIX.length;

		if (currentOctets + octets > limit) {
			parts.push(current);
			current = "";
			currentOctets = 0;
		}

		current += char;
		currentOctets += octets;
	}

	parts.push(current);

	return parts.join(`\r\n${CONTINUATION_PREFIX}`);
}

function formatICSUtc(epochMs: number): string {
	return `${new Date(epochMs).toISOString().slice(0, 19).replaceAll(/[-:]/g, "")}Z`;
}

function endOfNewYorkDayUtc(isoDate: string): string {
	const [year, month, day] = isoDate.split("-").map(Number);
	const wallClock = Date.UTC(year, month - 1, day, 23, 59, 59);

	const offsetName = new Intl.DateTimeFormat("en-US", {
		timeZone: NEW_YORK,
		timeZoneName: "shortOffset",
	})
		.formatToParts(new Date(wallClock))
		.find((part) => part.type === "timeZoneName")?.value;

	const offset = /^GMT([+-]\d+)$/.exec(offsetName ?? "");

	if (!offset) throw new Error(`Unexpected New York offset: ${offsetName}`);

	return formatICSUtc(wallClock - Number(offset[1]) * 60 * 60 * 1000);
}

function parseISODateLocal(isoDate: string): Date {
	const [year, month, day] = isoDate.split("-").map(Number);

	return new Date(year, month - 1, day);
}

function escapeICSText(text: string): string {
	return text
		.replaceAll("\\", "\\\\")
		.replaceAll(";", "\\;")
		.replaceAll(",", "\\,")
		.replaceAll(/\r\n|\r|\n/g, "\\n");
}
