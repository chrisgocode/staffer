export interface ClassSchedule {
	days: string;
	startTime: string;
	endTime: string;
	dates: string;
}

export interface BlockedTimeRange {
	dayOfWeek: number;
	startTime: string;
	endTime: string;
	source: "class" | "preference";
}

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

export function parse12HourTo24Hour(time: string): string | null {
	const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/.exec(time.trim().toLowerCase());

	const hasNoMeetingTime = !match;

	if (hasNoMeetingTime) return null;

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

export interface SemesterDates {
	startDate: string;
	endDate: string;
}

const CLASS_DATES =
	/^\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\s*-\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\s*$/;

function fourDigitYear(year: number | undefined) {
	if (year === undefined) return undefined;

	return year < 100 ? 2000 + year : year;
}

function isoDate(year: number, month: number, day: number) {
	return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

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
	const firstYear = fourDigitYear(startYear) ?? baseYear;
	let lastYear = fourDigitYear(endYear) ?? firstYear;
	const start = isoDate(firstYear, startMonth!, startDay!);
	let end = isoDate(lastYear, endMonth!, endDay!);

	const wrapsPastDecember = endYear === undefined && end < start;

	if (wrapsPastDecember) {
		lastYear += 1;
		end = isoDate(lastYear, endMonth!, endDay!);
	}

	return start <= semester.endDate && end >= semester.startDate;
}

export function getClassBlockedRanges(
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

		if (classDays.includes(dayOfWeek) && startTime && endTime) {
			blockedRanges.push({ dayOfWeek, startTime, endTime, source: "class" });
		}
	}

	return blockedRanges;
}

function parseTimeToMinutes(time: string): number {
	const match = time.trim().match(/(\d{1,2}):(\d{2})/);

	if (!match) {
		throw new Error(`Invalid time format: ${time}`);
	}

	const hours = parseInt(match[1], 10);
	const minutes = parseInt(match[2], 10);

	return hours * 60 + minutes;
}

export function doesShiftConflict(
	shiftStart: string,
	shiftEnd: string,
	blockedRanges: Pick<BlockedTimeRange, "startTime" | "endTime">[],
): boolean {
	const shiftStartMinutes = parseTimeToMinutes(shiftStart);
	const shiftEndMinutes = parseTimeToMinutes(shiftEnd);

	for (const blocked of blockedRanges) {
		const blockedStartMinutes = parseTimeToMinutes(blocked.startTime);
		const blockedEndMinutes = parseTimeToMinutes(blocked.endTime);

		if (
			shiftStartMinutes < blockedEndMinutes &&
			shiftEndMinutes > blockedStartMinutes
		) {
			return true;
		}
	}

	return false;
}

const WEEKDAY_KEYS = [
	"monday",
	"tuesday",
	"wednesday",
	"thursday",
	"friday",
] as const;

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

export function getBlockedRangesFromPreferences(
	preferences: Record<string, SchedulePreferences> | undefined,
	semester: string,
	dayOfWeek: number,
): BlockedTimeRange[] {
	if (!preferences || !Object.hasOwn(preferences, semester)) return [];
	const semesterPreferences = preferences[semester];
	const dayKey = new Map(WEEKDAY_KEYS.entries()).get(dayOfWeek);

	if (!dayKey || !Object.hasOwn(semesterPreferences, dayKey)) return [];
	const dayPref = semesterPreferences[dayKey];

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

	return dayPref.timeBlocks.map((block) => ({
		dayOfWeek,
		startTime: block.start,
		endTime: block.end,
		source: "preference" as const,
	}));
}

export function getAllBlockedRanges(
	classSchedule: ClassSchedule[] | undefined,
	preferences: Record<string, SchedulePreferences> | undefined,
	semester: { name: string; dates?: SemesterDates },
	dayOfWeek: number,
): BlockedTimeRange[] {
	return [
		...getClassBlockedRanges(classSchedule ?? [], dayOfWeek, semester.dates),
		...getBlockedRangesFromPreferences(preferences, semester.name, dayOfWeek),
	];
}

const SCHOOL_WEEKDAYS = [0, 1, 2, 3, 4];

export function blockedRangesByWeekday(
	staffMember: {
		classSchedule?: ClassSchedule[] | null;
		preferences?: {
			schedule?: Record<string, SchedulePreferences> | null;
		} | null;
	},
	semester: { name: string; dates?: SemesterDates },
): Record<number, BlockedTimeRange[]> {
	return Object.fromEntries(
		SCHOOL_WEEKDAYS.map((day) => [
			day,
			getAllBlockedRanges(
				staffMember.classSchedule ?? undefined,
				staffMember.preferences?.schedule ?? undefined,
				semester,
				day,
			),
		]),
	);
}
