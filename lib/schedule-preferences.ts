export type DayOfWeek =
	| "monday"
	| "tuesday"
	| "wednesday"
	| "thursday"
	| "friday";

export interface TimeBlock {
	start: string;
	end: string;
}

export interface DayPreference {
	isFullDayOff: boolean;
	timeBlocks: TimeBlock[];
}

export type SchedulePreferences = {
	[key in DayOfWeek]: DayPreference;
};

export const defaultSchedulePreferences: SchedulePreferences = {
	monday: { isFullDayOff: false, timeBlocks: [] },
	tuesday: { isFullDayOff: false, timeBlocks: [] },
	wednesday: { isFullDayOff: false, timeBlocks: [] },
	thursday: { isFullDayOff: false, timeBlocks: [] },
	friday: { isFullDayOff: false, timeBlocks: [] },
};

export const daysOfWeek: { key: DayOfWeek; label: string; short: string }[] = [
	{ key: "monday", label: "Monday", short: "Mon" },
	{ key: "tuesday", label: "Tuesday", short: "Tue" },
	{ key: "wednesday", label: "Wednesday", short: "Wed" },
	{ key: "thursday", label: "Thursday", short: "Thu" },
	{ key: "friday", label: "Friday", short: "Fri" },
];

export function withFullDayToggled(day: DayPreference): DayPreference {
	return {
		...day,
		isFullDayOff: !day.isFullDayOff,
		timeBlocks: day.isFullDayOff ? day.timeBlocks : [],
	};
}

export function withTimeBlockAdded(day: DayPreference): DayPreference {
	return {
		...day,
		timeBlocks: [...day.timeBlocks, { start: "09:00", end: "17:00" }],
	};
}

export function withTimeBlockRemoved(
	day: DayPreference,
	index: number,
): DayPreference {
	return {
		...day,
		timeBlocks: day.timeBlocks.filter((_, i) => i !== index),
	};
}

export function withTimeBlockChanged(
	day: DayPreference,
	index: number,
	change: Partial<TimeBlock>,
): DayPreference {
	return {
		...day,
		timeBlocks: day.timeBlocks.map((block, i) =>
			i === index ? { ...block, ...change } : block,
		),
	};
}

function sameDay(a: DayPreference, b: DayPreference) {
	return (
		a.isFullDayOff === b.isFullDayOff &&
		a.timeBlocks.length === b.timeBlocks.length &&
		a.timeBlocks.every(
			(block, index) =>
				block.start === b.timeBlocks[index].start && block.end === b.timeBlocks[index].end,
		)
	);
}

export function unsavedDays(
	saved: SchedulePreferences | undefined,
	preferences: SchedulePreferences,
) {
	const baseline = saved ?? defaultSchedulePreferences;

	return daysOfWeek.flatMap(({ key, label }) =>
		sameDay(baseline[key], preferences[key]) ? [] : [label],
	);
}

export type PreferencesDraft = { semester: string; preferences: SchedulePreferences } | null;

export function shownPreferences(
	savedBySemester: Record<string, SchedulePreferences> | undefined,
	draft: PreferencesDraft,
	semester: string,
) {
	if (draft?.semester === semester) return draft.preferences;

	return savedBySemester?.[semester] ?? defaultSchedulePreferences;
}
