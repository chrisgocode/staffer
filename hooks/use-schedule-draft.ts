import type { ReactMutation } from "convex/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { api } from "@/convex/_generated/api";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { summarizeDraft, withShownIds } from "@/lib/schedule-draft";
import type { Shift } from "@/lib/types";

const SAVE_DEBOUNCE_MS = 600;

export function useScheduleDraft({
	semester,
	serverShifts,
	saveDraft,
}: {
	semester: string;
	serverShifts: Shift[];
	saveDraft: ReactMutation<typeof api.schedule.drafts.saveScheduleDraft>;
}) {
	const [pending, setPending] = useState<Shift[] | null>(null);
	const [shown, setShown] = useState({ source: serverShifts, shifts: serverShifts });

	if (shown.source !== serverShifts) {
		setShown({
			source: serverShifts,
			shifts: withShownIds(serverShifts, pending ?? shown.shifts),
		});
	}

	useEffect(() => {
		if (!pending) return undefined;

		const persist = async () => {
			try {
				await saveDraft({
					semester,
					shifts: pending.map((shift) => ({
						userId: shift.userId,
						dayOfWeek: shift.dayOfWeek,
						startTime: shift.startTime,
						endTime: shift.endTime,
					})),
				});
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

	const shifts = pending ?? shown.shifts;

	const editShifts = (next: Shift[]) => {
		setPending((current) => {
			const base = current ?? shown.shifts;

			return summarizeDraft(next, base).total === 0 ? current : next;
		});
	};

	return { shifts, editShifts, isSaving: pending !== null };
}
