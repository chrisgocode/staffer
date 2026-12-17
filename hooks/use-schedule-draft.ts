import type { ReactMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { api } from "@/convex/_generated/api";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { summarizeDraft, withShownIds } from "@/lib/schedule-draft";
import type { Shift } from "@/lib/types";

const SAVE_DEBOUNCE_MS = 600;

function draftArgs(semester: string, shifts: Shift[]) {
	return {
		semester,
		shifts: shifts.map((shift) => ({
			userId: shift.userId,
			dayOfWeek: shift.dayOfWeek,
			startTime: shift.startTime,
			endTime: shift.endTime,
		})),
	};
}

export function useScheduleDraft({
	semester,
	serverShifts,
	saveDraft,
}: {
	semester: string;
	serverShifts: Shift[];
	saveDraft: ReactMutation<typeof api.schedule.drafts.saveScheduleDraft>;
}) {
	const history = useRef<{ semester: string; before: Shift[]; after: Shift[] }[]>([]);
	const [pending, setPending] = useState<Shift[] | null>(null);
	const [shown, setShown] = useState({ source: serverShifts, shifts: serverShifts });
	const unsent = useRef<Parameters<typeof draftArgs> | null>(null);

	if (shown.source !== serverShifts) {
		setShown({
			source: serverShifts,
			shifts: withShownIds(serverShifts, pending ?? shown.shifts),
		});
	}

	useEffect(() => {
		unsent.current = pending && [semester, pending];

		if (!pending) return undefined;

		const persist = async () => {
			unsent.current = null;

			try {
				await saveDraft(draftArgs(semester, pending));
				setShown((current) => ({ ...current, shifts: pending }));
			} catch (error) {
				console.error("Failed to save schedule draft:", error);
				toast.error(getConvexErrorMessage(error, "Could not save your changes"));
			} finally {
				setPending((current) => (current === pending ? null : current));
			}
		};

		const timer = setTimeout(() => void persist(), SAVE_DEBOUNCE_MS);

		return () => clearTimeout(timer);
	}, [pending, semester, saveDraft]);

	useEffect(
		() => () => {
			if (!unsent.current) return;

			saveDraft(draftArgs(...unsent.current)).catch((error) => {
				toast.error(getConvexErrorMessage(error, "Could not save your changes"));
			});
		},
		[saveDraft],
	);

	const shifts = pending ?? shown.shifts;

	const editShifts = (next: Shift[]) => {
		if (!summarizeDraft(next, shifts).total) return;
		history.current = [...history.current.slice(-49), { semester, before: shifts, after: next }];
		setPending(next);
	};

	function undo() {
		const entry = history.current.at(-1);

		if (!entry || entry.semester !== semester || summarizeDraft(entry.after, shifts).total) return;
		history.current.pop();
		setPending(entry.before);
	}

	function clearHistory() {
		history.current = [];
	}

	return { shifts, editShifts, undo, clearHistory, isSaving: pending !== null };
}
