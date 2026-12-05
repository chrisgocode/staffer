import { useMutation } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";

type CalendarView = "month" | "week";

/**
 * The saved preference applies until the user changes it on this page; after
 * that the local choice shows while the save goes through.
 */
export function useCalendarPreferences(
	saved: { enlarged?: boolean; view?: CalendarView } | undefined,
) {
	const updateCalendarPreferences = useMutation(
		api.users.updateCalendarPreferences,
	);

	const [enlarged, setEnlarged] = useState<boolean>();
	const [view, setView] = useState<CalendarView>();

	const save = (preferences: { enlarged?: boolean; view?: CalendarView }) => {
		updateCalendarPreferences(preferences).catch(() =>
			toast.error("Couldn't save your calendar preference"),
		);
	};

	return {
		isCalendarEnlarged: enlarged ?? saved?.enlarged ?? false,
		calendarView: view ?? saved?.view ?? "month",
		handleEnlargeToggle: (next: boolean) => {
			setEnlarged(next);
			save({ enlarged: next });
		},
		handleViewChange: (next: CalendarView) => {
			setView(next);
			save({ view: next });
		},
	};
}
