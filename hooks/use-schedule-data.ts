import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "@/convex/_generated/api";
import { getStaffColor } from "@/lib/schedule-colors";
import type { Shift, StaffMember } from "@/lib/types";

type ServerShift = Omit<Shift, "color" | "zIndex">;

const FALLBACK_COLOR =
	"bg-muted-foreground/20 border-muted-foreground/50 text-foreground";

function withStaffColors(
	shifts: ServerShift[],
	staff: Array<{ _id: ServerShift["userId"] }>,
): Shift[] {
	return shifts.map((shift, index) => {
		const staffIndex = staff.findIndex((member) => member._id === shift.userId);

		return {
			...shift,
			color: staffIndex === -1 ? FALLBACK_COLOR : getStaffColor(staffIndex),
			zIndex: index + 1,
		};
	});
}

export function useScheduleData(semester: string) {
	const scheduleData = useQuery(
		api.schedule.schedule.getScheduleForSemester,
		semester ? { semester } : "skip",
	);

	const draftData = useQuery(
		api.schedule.drafts.getScheduleDraft,
		semester ? { semester } : "skip",
	);

	const staffData = useQuery(api.schedule.schedule.getStaffMembers);

	const saveDraft = useMutation(api.schedule.drafts.saveScheduleDraft);
	const publishDraft = useMutation(api.schedule.drafts.publishScheduleDraft);
	const discardDraft = useMutation(api.schedule.drafts.discardScheduleDraft);

	const publishedShifts = useMemo(
		() =>
			staffData && scheduleData
				? withStaffColors(scheduleData.shifts, staffData)
				: [],
		[scheduleData, staffData],
	);

	const draft = useMemo(
		() =>
			staffData && draftData
				? { ...draftData, shifts: withStaffColors(draftData.shifts, staffData) }
				: null,
		[draftData, staffData],
	);

	const staffMembers: StaffMember[] = useMemo(() => {
		if (!staffData) return [];

		return staffData.map((staff, index) => ({
			...staff,
			color: getStaffColor(index),
		}));
	}, [staffData]);

	return {
		publishedShifts,
		draft,
		staffMembers,
		saveDraft,
		publishDraft,
		discardDraft,
		isLoading:
			scheduleData === undefined ||
			draftData === undefined ||
			staffData === undefined,
	};
}
