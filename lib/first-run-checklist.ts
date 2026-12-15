export const CHECKLIST_STEPS = ["schedule", "preferences", "calendar"] as const;

export type ChecklistStepKey = (typeof CHECKLIST_STEPS)[number];

export type ChecklistStudent = {
	schedule?: {
		current?: { filename?: string };
		upload?: { kind: "parsing"; filename?: string } | { kind: "rejected"; message: string };
	};
	savedPreferenceSemesters?: string[];
	calendarFetchedAt?: number;
	dismissedChecklistSteps?: ChecklistStepKey[];
};

type StepState = "todo" | "reading" | "done" | "skipped";

const STEP_COPY: Record<ChecklistStepKey, { title: string; detail: string }> = {
	schedule: {
		title: "Upload your class schedule",
		detail: "So you are never scheduled during class.",
	},
	preferences: {
		title: "Set your schedule preferences",
		detail: "Mark days or times you would rather not work.",
	},
	calendar: {
		title: "Subscribe to your calendar",
		detail: "Your shifts and events appear in your calendar app.",
	},
};

function completion(student: ChecklistStudent, key: ChecklistStepKey): StepState {
	if (key === "schedule") {
		if (student.schedule?.current) return "done";

		if (student.schedule?.upload?.kind === "parsing") return "reading";

		return "todo";
	}

	if (key === "preferences") {
		return (student.savedPreferenceSemesters ?? []).length > 0 ? "done" : "todo";
	}

	return student.calendarFetchedAt === undefined ? "todo" : "done";
}

export function checklistSteps(student: ChecklistStudent) {
	return CHECKLIST_STEPS.map((key) => {
		const done = completion(student, key);
		const skipped = done !== "done" && student.dismissedChecklistSteps?.includes(key);
		const upload = student.schedule?.upload;

		return {
			key,
			title: STEP_COPY[key].title,
			state: skipped ? "skipped" : done,
			detail:
				done === "reading" && upload?.kind === "parsing"
					? `Reading ${upload.filename ?? "your schedule"}…`
					: STEP_COPY[key].detail,
		};
	});
}

export function isChecklistFinished(steps: ReturnType<typeof checklistSteps>) {
	return steps.every((step) => step.state === "done" || step.state === "skipped");
}
