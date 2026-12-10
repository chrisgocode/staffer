export type SemesterDates = {
	semester: string;
	startDate: string;
	endDate: string;
};

type PublishedSchedule = {
	semester: string;
	createdAt: number;
};

const SEASONS_THAT_PREVIEW_THE_NEXT_SEMESTER = ["Spring ", "Summer "];

export function resolveStudentSemesters({
	semesters,
	publishedSchedules,
	today,
}: {
	semesters: SemesterDates[];
	publishedSchedules: PublishedSchedule[];
	today: string;
}) {
	const ordered = semesters.toSorted((a, b) =>
		a.startDate.localeCompare(b.startDate),
	);

	const currentIndex = ordered.findIndex(
		(semester) => semester.startDate <= today && today <= semester.endDate,
	);

	return currentIndex === -1
		? betweenSemesters(ordered, publishedSchedules, today)
		: duringSemester(ordered, currentIndex, publishedSchedules);
}

function duringSemester(
	ordered: SemesterDates[],
	currentIndex: number,
	publishedSchedules: PublishedSchedule[],
) {
	const current = ordered[currentIndex].semester;
	const next = ordered.at(currentIndex + 1)?.semester;

	const canPreviewNext =
		next !== undefined &&
		SEASONS_THAT_PREVIEW_THE_NEXT_SEMESTER.some((season) =>
			current.startsWith(season),
		) &&
		isPublished(publishedSchedules, next);

	return {
		defaultSemester: current,
		allowedSemesters: canPreviewNext ? [current, next] : [current],
	};
}

function betweenSemesters(
	ordered: SemesterDates[],
	publishedSchedules: PublishedSchedule[],
	today: string,
) {
	const next = ordered.find((semester) => semester.startDate > today)?.semester;

	const previousPublished = ordered.findLast(
		(semester) =>
			semester.endDate < today &&
			isPublished(publishedSchedules, semester.semester),
	)?.semester;

	const latestPublished = publishedSchedules
		.toSorted((a, b) => b.createdAt - a.createdAt)
		.at(0)?.semester;

	const defaultSemester =
		next !== undefined && isPublished(publishedSchedules, next)
			? next
			: (previousPublished ?? latestPublished);

	return {
		defaultSemester,
		allowedSemesters: defaultSemester === undefined ? [] : [defaultSemester],
	};
}

function isPublished(publishedSchedules: PublishedSchedule[], semester: string) {
	return publishedSchedules.some((schedule) => schedule.semester === semester);
}
