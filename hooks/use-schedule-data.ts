import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "@/convex/_generated/api";
import { getStaffColor } from "@/lib/schedule-colors";
import type { Shift, StaffMember } from "@/lib/types";

export function useScheduleData(semester: string) {
	const scheduleData = useQuery(
		api.schedule.schedule.getScheduleForSemester,
		semester ? { semester } : "skip",
	);

	const staffData = useQuery(api.schedule.schedule.getStaffMembers);

	const publishSchedule = useMutation(api.schedule.schedule.publishSchedule);

	const publishedShifts: Shift[] = useMemo(() => {
		if (!scheduleData?.shifts || !staffData) return [];

		return scheduleData.shifts.map((shift, index) => {
			const staffIndex = staffData.findIndex((s) => s._id === shift.userId);
			const fallbackColor = "bg-muted-foreground/20 border-muted-foreground/50 text-foreground";

			return {
				...shift,
				color: staffIndex === -1 ? fallbackColor : getStaffColor(staffIndex),
				zIndex: index + 1,
			};
		});
	}, [scheduleData, staffData]);

	const staffMembers: StaffMember[] = useMemo(() => {
		if (!staffData) return [];

		return staffData.map((staff, index) => ({
			...staff,
			color: getStaffColor(index),
		}));
	}, [staffData]);

	return {
		scheduleId: scheduleData?._id,
		publishedShifts,
		staffMembers,
		publishSchedule,
		isLoading: scheduleData === undefined || staffData === undefined,
	};
}
