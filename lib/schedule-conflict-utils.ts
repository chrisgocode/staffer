export interface ClassSchedule {
	days: string; // "MoWeFr", "TuTh", etc.
	startTime: string; // "12:30 pm"
	endTime: string; // "1:45 pm"
	dates: string;
}

export interface BlockedTimeRange {
	dayOfWeek: number; // 0-4 (Mon-Fri)
	startTime: string; // "12:30" (24-hour format)
	endTime: string; // "13:45" (24-hour format)
	source: "class" | "preference"; // Source of the blocked range
}

/**
 * Parse abbreviated day format to day indices
 * Mo=0, Tu=1, We=2, Th=3, Fr=4
 */
export function parseDaysToIndices(days: string): number[] {
	const dayMap = new Map([
		["Mo", 0],
		["Tu", 1],
		["We", 2],
		["Th", 3],
		["Fr", 4],
	]);

	const indices: number[] = [];
	const dayPattern = /(Mo|Tu|We|Th|Fr)/g;
	let match;

	while ((match = dayPattern.exec(days)) !== null) {
		const dayIndex = dayMap.get(match[0]);

		if (dayIndex !== undefined && !indices.includes(dayIndex)) {
			indices.push(dayIndex);
		}
	}

	return indices.toSorted((a, b) => a - b);
}

/**
 * Convert 12-hour time format to 24-hour format
 * "12:30 pm" → "12:30"
 * "1:45 pm" → "13:45"
 * "9:00 am" → "09:00"
 */
export function parse12HourTo24Hour(time: string): string | null {
	const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/.exec(time.trim().toLowerCase());

	// "TBA" and other non-times: the class has no meeting time to block.
	if (!match) return null;

	let hours = parseInt(match[1], 10);
	const minutes = match[2];
	const period = match[3];

	if (period === "pm" && hours !== 12) {
		hours += 12;
	} else if (period === "am" && hours === 12) {
		hours = 0;
	}

	if (hours > 23 || Number(minutes) > 59) return null;

	return `${hours.toString().padStart(2, "0")}:${minutes}`;
}

/** A semester's first and last day, as YYYY-MM-DD. */
export interface SemesterDates {
	startDate: string;
	endDate: string;
}

const CLASS_DATES =
	/^\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\s*-\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\s*$/;

/** "26" → 2026; four-digit years pass through. */
function fullYear(year: number | undefined) {
	if (year === undefined) return undefined;

	return year < 100 ? 2000 + year : year;
}

function isoDate(year: number, month: number, day: number) {
	return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Whether a class (by its registrar dates, "1/20 - 5/6" or
 * "01/20/2026 - 05/06/2026") meets during a semester. Dates without a year
 * take the semester's year. Unless the dates are readable and clearly fall
 * outside the semester, the class counts as meeting.
 */
export function classMeetsDuringSemester(
	dates: string,
	semester: SemesterDates | undefined,
): boolean {
	const match = CLASS_DATES.exec(dates);

	if (!semester || !match) return true;

	const [startMonth, startDay, startYear, endMonth, endDay, endYear] = match
		.slice(1)
		.map((part) => (part === undefined ? undefined : Number(part)));

	const baseYear = Number(semester.startDate.slice(0, 4));
	const firstYear = fullYear(startYear) ?? baseYear;
	let lastYear = fullYear(endYear) ?? firstYear;
	const start = isoDate(firstYear, startMonth!, startDay!);
	let end = isoDate(lastYear, endMonth!, endDay!);

	// A year-less range that wraps past December ends the following year.
	if (endYear === undefined && end < start) {
		lastYear += 1;
		end = isoDate(lastYear, endMonth!, endDay!);
	}

	return start <= semester.endDate && end >= semester.startDate;
}

/**
 * Get all blocked time ranges for a user on a specific day. With the
 * semester's dates, classes that do not meet during that semester are skipped.
 */
export function getBlockedRangesForUser(
	classSchedule: ClassSchedule[],
	dayOfWeek: number,
	semesterDates?: SemesterDates,
): BlockedTimeRange[] {
	const blockedRanges: BlockedTimeRange[] = [];

	for (const classItem of classSchedule) {
		if (!classMeetsDuringSemester(classItem.dates, semesterDates)) continue;
		const classDays = parseDaysToIndices(classItem.days);

		const startTime = parse12HourTo24Hour(classItem.startTime);
		const endTime = parse12HourTo24Hour(classItem.endTime);

		// Check if this class occurs on the requested day
		if (classDays.includes(dayOfWeek) && startTime && endTime) {
			blockedRanges.push({ dayOfWeek, startTime, endTime, source: "class" });
		}
	}

	return blockedRanges;
}

/**
 * Convert a time string (24-hour format) to minutes since midnight
 * Handles both zero-padded ("09:00") and non-zero-padded ("9:00") formats
 * "9:00" → 540, "13:30" → 810, "09:00" → 540
 */
function parseTimeToMinutes(time: string): number {
	const match = time.trim().match(/(\d{1,2}):(\d{2})/);

	if (!match) {
		throw new Error(`Invalid time format: ${time}`);
	}

	const hours = parseInt(match[1], 10);
	const minutes = parseInt(match[2], 10);

	return hours * 60 + minutes;
}

/**
 * Check if a shift time conflicts with any blocked time ranges
 * Returns true if there is a conflict
 */
export function doesShiftConflict(
	shiftStart: string,
	shiftEnd: string,
	blockedRanges: BlockedTimeRange[],
): boolean {
	// Normalize shift times to minutes since midnight for reliable comparison
	const shiftStartMinutes = parseTimeToMinutes(shiftStart);
	const shiftEndMinutes = parseTimeToMinutes(shiftEnd);

	for (const blocked of blockedRanges) {
		// Normalize blocked times to minutes since midnight
		const blockedStartMinutes = parseTimeToMinutes(blocked.startTime);
		const blockedEndMinutes = parseTimeToMinutes(blocked.endTime);

		// Check for any overlap between shift and blocked time
		// Overlap occurs if: shiftStart < blockedEnd AND shiftEnd > blockedStart
		if (
			shiftStartMinutes < blockedEndMinutes &&
			shiftEndMinutes > blockedStartMinutes
		) {
			return true;
		}
	}

	return false;
}

interface SchedulePreferences {
	monday: {
		isFullDayOff: boolean;
		timeBlocks: Array<{ start: string; end: string }>;
	};
	tuesday: {
		isFullDayOff: boolean;
		timeBlocks: Array<{ start: string; end: string }>;
	};
	wednesday: {
		isFullDayOff: boolean;
		timeBlocks: Array<{ start: string; end: string }>;
	};
	thursday: {
		isFullDayOff: boolean;
		timeBlocks: Array<{ start: string; end: string }>;
	};
	friday: {
		isFullDayOff: boolean;
		timeBlocks: Array<{ start: string; end: string }>;
	};
}

/**
 * Get blocked time ranges from schedule preferences for a specific day and semester
 */
export function getBlockedRangesFromPreferences(
	preferences: Record<string, SchedulePreferences> | undefined,
	semester: string,
	dayOfWeek: number, // 0-4 (Mon-Fri)
): BlockedTimeRange[] {
	if (!preferences) return [];

	// Look up preferences for the specific semester
	// SAFETY: widens to undefined because indexing a Record hides that the key
	// may be missing.
	const semesterPreferences = preferences[semester] as
		| SchedulePreferences
		| undefined;

	if (!semesterPreferences) return [];

	const dayMap = new Map<number, keyof SchedulePreferences>([
		[0, "monday"],
		[1, "tuesday"],
		[2, "wednesday"],
		[3, "thursday"],
		[4, "friday"],
	]);

	const dayKey = dayMap.get(dayOfWeek);

	if (!dayKey) return [];

	// SAFETY: widens to undefined so preferences stored without this day are
	// treated as having no blocks.
	const dayPref = semesterPreferences[dayKey] as
		| SchedulePreferences[typeof dayKey]
		| undefined;

	if (!dayPref) return [];

	// If full day is off, return a range covering entire day
	if (dayPref.isFullDayOff) {
		return [
			{
				dayOfWeek,
				startTime: "00:00",
				endTime: "23:59",
				source: "preference" as const,
			},
		];
	}

	// Convert time blocks to blocked ranges
	return dayPref.timeBlocks.map((block) => ({
		dayOfWeek,
		startTime: block.start, // Already in "HH:MM" format
		endTime: block.end,
		source: "preference" as const,
	}));
}

/**
 * Get all blocked ranges combining class schedule and preferences for a specific semester
 */
export function getAllBlockedRanges(
	classSchedule: ClassSchedule[] | undefined,
	preferences: Record<string, SchedulePreferences> | undefined,
	semester: string,
	dayOfWeek: number,
	semesterDates?: SemesterDates,
): BlockedTimeRange[] {
	const classRanges = getBlockedRangesForUser(
		classSchedule ?? [],
		dayOfWeek,
		semesterDates,
	);

	const preferenceRanges = getBlockedRangesFromPreferences(
		preferences,
		semester,
		dayOfWeek,
	);

	// Combine both sources of blocked ranges
	return [...classRanges, ...preferenceRanges];
}
