"use client";

import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useScheduleData } from "@/hooks/use-schedule-data";
import { useScheduleInteraction } from "@/hooks/use-schedule-interaction";
import { useShiftDragDrop } from "@/hooks/use-shift-drag-drop";
import { useShiftResize } from "@/hooks/use-shift-resize";
import { blockedRangesByWeekday } from "@/lib/schedule-conflict-utils";
import {
	gridViewOf,
	hasUnpublishedChanges,
} from "@/lib/schedule-interaction";
import type { Shift } from "@/lib/types";
import { ScheduleGrid } from "./ScheduleGrid";
import { ScheduleHeader } from "./ScheduleHeader";
import { ShiftDetailsDialog } from "./ShiftDetailsDialog";
import { StaffSidebar } from "./StaffSidebar";

export function StaffScheduleCalendar() {
	const [weekOffset, setWeekOffset] = useState(0);
	const semesterData = useQuery(api.schedule.schedule.listSemesters);
	const [chosenSemester, setChosenSemester] = useState<string | null>(null);

	const [editor, setEditor] = useState<
		| { kind: "published" }
		| { kind: "editing"; semester: string; shifts: Shift[] }
		| { kind: "publishing"; semester: string; shifts: Shift[] }
	>({ kind: "published" });

	const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
	const isPublishing = editor.kind === "publishing";

	const selectedSemester =
		chosenSemester ??
		semesterData?.defaultSemester ??
		semesterData?.semesters[0]?.semester ??
		"";

	const semesterDates = semesterData?.semesters.find(
		(item) => item.semester === selectedSemester,
	);

	const { publishedShifts, staffMembers, publishSchedule, isLoading } =
		useScheduleData(selectedSemester);

	const shifts =
		editor.kind !== "published" && editor.semester === selectedSemester
			? editor.shifts
			: publishedShifts;

	const setShifts = (update: Shift[] | ((prev: Shift[]) => Shift[])) => {
		setEditor((prev) => {
			if (prev.kind === "publishing") return prev;

			const current =
				prev.kind === "editing" && prev.semester === selectedSemester
					? prev.shifts
					: publishedShifts;

			return {
				kind: "editing",
				semester: selectedSemester,
				shifts: Array.isArray(update) ? update : update(current),
			};
		});
	};

	const { interaction, dispatch, getInteraction } = useScheduleInteraction();

	const dragDropHandlers = useShiftDragDrop({
		interaction,
		dispatch,
		shifts,
		onShiftsChange: setShifts,
		staffMembers,
		semesterDates,
	});

	const resizeHandlers = useShiftResize({
		getInteraction,
		dispatch,
		shifts,
		onShiftsChange: setShifts,
		staffMembers,
		semesterDates,
	});

	const { staffMember } = interaction;

	const blockedRangesOfInteractingStaffMember = useMemo(
		() =>
			staffMember &&
			blockedRangesByWeekday(staffMember, {
				name: selectedSemester,
				dates: semesterDates,
			}),
		[staffMember, selectedSemester, semesterDates],
	);

	const bringToFront = (shiftId: string) => {
		setShifts((prev) => {
			const maxZ = Math.max(...prev.map((s) => s.zIndex));

			return prev.map((s) =>
				s._id === shiftId ? { ...s, zIndex: maxZ + 1 } : s,
			);
		});
	};

	const handleShiftClick = (shiftId: string) => {
		bringToFront(shiftId);
		const shift = shifts.find((s) => s._id === shiftId);

		if (shift) setSelectedShift(shift);
	};

	const handleDayDragOver = (e: React.DragEvent, dayIndex: number) => {
		e.preventDefault();
		e.dataTransfer.dropEffect =
			interaction.kind === "movingShift" ? "move" : "copy";

		const rect = e.currentTarget.getBoundingClientRect();
		dragDropHandlers.handleDayDragOver(e, dayIndex, rect);
	};

	const handleDayDrop = (e: React.DragEvent, dayIndex: number) => {
		e.preventDefault();
		dragDropHandlers.handleDayDrop(dayIndex);
	};

	const handleDeleteShift = (shiftId: string) => {
		setShifts((prev) => prev.filter((s) => s._id !== shiftId));
	};

	const handlePublish = async () => {
		if (isPublishing) return;

		const draft = { semester: selectedSemester, shifts };
		setEditor({ kind: "publishing", ...draft });

		try {
			await publishSchedule({
				semester: draft.semester,
				shifts: draft.shifts.map((s) => ({
					userId: s.userId,
					dayOfWeek: s.dayOfWeek,
					startTime: s.startTime,
					endTime: s.endTime,
				})),
			});
			setEditor({ kind: "published" });
			toast.success("Schedule published successfully!");
		} catch (error) {
			console.error("Failed to publish schedule:", error);
			setEditor({ kind: "editing", ...draft });
			toast.error("Failed to publish schedule");
		}
	};

	const draftDiffersFromPublished = useMemo(
		() => hasUnpublishedChanges(shifts, publishedShifts),
		[shifts, publishedShifts],
	);

	if (isLoading) {
		return (
			<div className="w-full h-full bg-background p-6 flex items-center justify-center">
				<div className="text-muted-foreground">Loading schedule...</div>
			</div>
		);
	}

	return (
		<div className="w-full h-full bg-background p-6">
			<Card className="w-full h-full bg-card border-border">
				<div className="p-6 space-y-6">
					<ScheduleHeader
						selectedSemester={selectedSemester}
						semesters={
							semesterData?.semesters.map((item) => item.semester) ?? []
						}
						onSemesterChange={setChosenSemester}
						weekOffset={weekOffset}
						onWeekOffsetChange={setWeekOffset}
						hasUnpublishedChanges={draftDiffersFromPublished}
						onPublish={() => void handlePublish()}
						isPublishing={isPublishing}
					/>

					<div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
						<StaffSidebar
							staffMembers={staffMembers}
							shifts={shifts}
							onDragStart={dragDropHandlers.handleStaffDragStart}
							onDragEnd={dragDropHandlers.handleStaffDragEnd}
						/>

						<ScheduleGrid
							shifts={shifts}
							{...gridViewOf(interaction)}
							blockedRanges={blockedRangesOfInteractingStaffMember}
							containerRef={resizeHandlers.containerRef}
							onDeleteShift={({ shiftId }) => handleDeleteShift(shiftId)}
							onShiftClick={handleShiftClick}
							onShiftDragStart={(e, shift) =>
								dragDropHandlers.handleShiftDragStart(shift)
							}
							onShiftDragEnd={dragDropHandlers.handleShiftDragEnd}
							onDayDragOver={handleDayDragOver}
							onDayDragLeave={dragDropHandlers.handleDayDragLeave}
							onDayDrop={handleDayDrop}
							onMouseDownTop={(e, shift, edge) =>
								resizeHandlers.handleMouseDown(e, shift, edge)
							}
							onMouseDownBottom={(e, shift, edge) =>
								resizeHandlers.handleMouseDown(e, shift, edge)
							}
						/>
					</div>
				</div>
			</Card>

			<ShiftDetailsDialog
				shift={selectedShift}
				isOpen={selectedShift !== null}
				onClose={() => setSelectedShift(null)}
			/>
		</div>
	);
}
