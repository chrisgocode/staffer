export type ScheduleHeaderControl = "semesterPicker";

export type ScheduleEditorView =
	| { status: "loading" }
	| { status: "noSemesters"; heading: string; message: string }
	| {
			status: "ready";
			headerNote: string;
			headerControls: ScheduleHeaderControl[];
	  };

export function scheduleEditorView({
	semesters,
	schedule,
	draft,
	staff,
}: {
	semesters: readonly unknown[] | undefined;
	schedule: unknown;
	draft: unknown;
	staff: readonly unknown[] | undefined;
}): ScheduleEditorView {
	if (semesters === undefined) return { status: "loading" };

	if (semesters.length === 0) {
		return {
			status: "noSemesters",
			heading: "No semesters yet",
			message:
				"Semesters arrive from the BU registrar import. Once one is imported, you can build its weekly staff schedule here.",
		};
	}

	if (schedule === undefined || draft === undefined || staff === undefined) {
		return { status: "loading" };
	}

	return {
		status: "ready",
		headerNote: "The weekly pattern that repeats all semester.",
		headerControls: ["semesterPicker"],
	};
}
