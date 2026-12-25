import { groupBy } from "./group-by";
import { formatTimeRange } from "./date-utils";
import {
	type ClassSchedule,
	doesShiftConflict,
	getBlockedRangesFromPreferences,
	getClassBlockedRanges,
	type SemesterDates,
} from "./schedule-conflict-utils";
import { GRID_END_HOUR, GRID_START_HOUR } from "./schedule-utils";
import type { Shift, StaffMember } from "./types";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const WEEKDAY_PLURALS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays"];

export const QUARTER_HOURS = Array.from(
	{ length: (GRID_END_HOUR - GRID_START_HOUR) * 4 + 1 },
	(_, index) => {
		const minutes = GRID_START_HOUR * 60 + index * 15;

		return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
	},
);

type Placement = { userId: string; dayOfWeek: number; startTime: string; endTime: string };

type DraftShift = Placement & { _id: string };

function minutesOf(time: string) {
	const [hours, minutes] = time.split(":").map(Number);

	return hours * 60 + minutes;
}

function hoursOf(shifts: Placement[]) {
	const minutes = shifts.reduce(
		(total, shift) => total + minutesOf(shift.endTime) - minutesOf(shift.startTime),
		0,
	);

	return String(Math.round((minutes / 60) * 100) / 100);
}

export function scheduledPeople(staff: StaffMember[], shifts: Shift[]): StaffMember[] {
	const active = new Set(staff.map((member) => member._id));

	const former = new Map(
		shifts.flatMap(({ userId, userName, color }) =>
			active.has(userId)
				? []
				: [[userId, { _id: userId, name: userName, color, lostAccess: true }] as const],
		),
	);

	return former.size ? [...staff, ...former.values()] : staff;
}

export function lostAccessNote(name: string) {
	return `${name} no longer has student access. Their shifts can only be deleted.`;
}

export function peopleRows<
	Member extends { _id: string; name: string },
	MemberShift extends DraftShift,
>(staff: Member[], shifts: MemberShift[]) {
	const roster = groupBy(shifts, (shift) => shift.userId);

	return staff.map((member) => {
		const own = (roster.get(member._id) ?? [])
			.toSorted(
				(a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime),
			);

		return {
			...member,
			weeklyHours: `${hoursOf(own)} h`,
			days: WEEKDAYS.map((day, index) => {
				const onDay = own.filter((shift) => shift.dayOfWeek === index);

				return { day, hours: onDay.length > 0 ? hoursOf(onDay) : null };
			}),
			shifts: own,
		};
	});
}

export function shiftSheetPreview({
	shift,
	shiftId,
	staffMember,
	semester,
	shifts,
}: {
	shift: Placement;
	shiftId: string | null;
	staffMember: {
		name: string;
		lostAccess?: boolean;
		classSchedule?: ClassSchedule[] | null;
		preferences?: { schedule?: Parameters<typeof getBlockedRangesFromPreferences>[0] | null } | null;
	};
	semester: { name: string; dates?: SemesterDates };
	shifts: DraftShift[];
}) {
	const { name } = staffMember;

	if (shift.endTime <= shift.startTime) {
		return { problems: ["End must be after the start"], warnings: [] };
	}

	const overlaps = (range: { startTime: string; endTime: string }) =>
		doesShiftConflict(shift.startTime, shift.endTime, [range]);

	const classes = getClassBlockedRanges(
		staffMember.classSchedule ?? [],
		shift.dayOfWeek,
		semester.dates,
	).filter(overlaps);

	const ownShifts = shifts.filter(
		(other) =>
			other._id !== shiftId &&
			other.userId === shift.userId &&
			other.dayOfWeek === shift.dayOfWeek &&
			overlaps(other),
	);

	const preferences = getBlockedRangesFromPreferences(
		staffMember.preferences?.schedule ?? undefined,
		semester.name,
		shift.dayOfWeek,
	).filter(overlaps);

	const dayOff = preferences.some(
		(range) => range.startTime === "00:00" && range.endTime === "23:59",
	);

	return {
		problems: [
			...(staffMember.lostAccess ? [lostAccessNote(name)] : []),
			...classes.map(
				(range) => `${name} has class ${formatTimeRange(range.startTime, range.endTime)}`,
			),
			...ownShifts.map(
				(other) =>
					`Overlaps ${name}'s shift ${formatTimeRange(other.startTime, other.endTime)}`,
			),
		],
		warnings: dayOff
			? [`${name} prefers ${WEEKDAY_PLURALS[shift.dayOfWeek]} off`]
			: preferences.map(
					(range) =>
						`${name} prefers not to work ${formatTimeRange(range.startTime, range.endTime)}`,
				),
	};
}

export function weeklyComparisons(staff: { _id: string }[], shifts: Placement[]) {
	const comparisons = new Map<string, string>();

	if (staff.length < 3) return comparisons;
	const totals = new Map(staff.map((member) => [member._id, 0]));

	for (const shift of shifts) {
		const current = totals.get(shift.userId);

		if (current === undefined) continue;
		totals.set(shift.userId, current + minutesOf(shift.endTime) - minutesOf(shift.startTime));
	}

	const sorted = [...totals.values()].toSorted((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;

	for (const [id, total] of totals) {
		if (total === median) continue;
		const hours = Math.round(Math.abs(total - median) / 60 * 100) / 100;

		comparisons.set(id, `${hours} h ${total > median ? "above" : "below"} median`);
	}

	return comparisons;
}

export function rosterHours<T extends { _id: string; name: string }>(
	staff: T[],
	shifts: Placement[],
	order: string,
) {
	const byPerson = groupBy(shifts, (s) => s.userId);

	const rows = staff.map((member) => ({
		member,
		hours: Number(hoursOf(byPerson.get(member._id) ?? [])),
	}));

	const sorted = rows.map((r) => r.hours).toSorted((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);

	const median = sorted.length
		? (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2
		: 0;

	return {
		median,
		maximum: Math.max(1, sorted.at(-1) ?? 0),
		rows: rows
			.filter((r) => order !== "unscheduled" || !r.hours)
			.toSorted(
				(a, b) =>
					(order === "hours" ? a.hours - b.hours : 0) || a.member.name.localeCompare(b.member.name),
			),
	};
}
