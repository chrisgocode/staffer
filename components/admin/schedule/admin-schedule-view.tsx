"use client";

import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useScheduleData } from "@/hooks/use-schedule-data";
import { useShiftDragDrop } from "@/hooks/use-shift-drag-drop";
import { useShiftResize } from "@/hooks/use-shift-resize";
import {
	type BlockedTimeRange,
	getAllBlockedRanges,
} from "@/lib/schedule-conflict-utils";
import type { Shift } from "@/lib/types";
import { ScheduleGrid } from "./ScheduleGrid";
import { ScheduleHeader } from "./ScheduleHeader";
import { ShiftDetailsDialog } from "./ShiftDetailsDialog";
import { StaffSidebar } from "./StaffSidebar";

export function StaffScheduleCalendar() {
	const [weekOffset, setWeekOffset] = useState(0);
	const semesterData = useQuery(api.schedule.schedule.listSemesters);
	const [chosenSemester, setChosenSemester] = useState<string | null>(null);

	// Unpublished edits. Until the admin edits a semester, it shows the
	// published schedule as it changes.
	const [draft, setDraft] = useState<{
		semester: string;
		shifts: Shift[];
	} | null>(null);

	const [isPublishing, setIsPublishing] = useState(false);
	const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
	const [isDialogOpen, setIsDialogOpen] = useState(false);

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
		draft?.semester === selectedSemester ? draft.shifts : publishedShifts;

	const setShifts = (update: Shift[] | ((prev: Shift[]) => Shift[])) => {
		setDraft((prev) => {
			const current =
				prev?.semester === selectedSemester ? prev.shifts : publishedShifts;

			return {
				semester: selectedSemester,
				shifts: Array.isArray(update) ? update : update(current),
			};
		});
	};

	const dragDropHandlers = useShiftDragDrop({
		shifts,
		onShiftsChange: setShifts,
		staffMembers,
		selectedSemester,
		semesterDates,
	});

	const resizeHandlers = useShiftResize({
		shifts,
		onShiftsChange: setShifts,
		staffMembers,
		selectedSemester,
		semesterDates,
	});

	// Calculate blocked ranges for dragged student, moving shift, or resizing shift
	const blockedRanges = useMemo(() => {
		let classSchedule = null;
		let preferences = null;
		let staffMember = null;

		// Check if dragging a staff member from sidebar
		if (dragDropHandlers.draggedStaff) {
			staffMember = dragDropHandlers.draggedStaff;
			classSchedule = staffMember.classSchedule ?? null;
			preferences = staffMember.preferences?.schedule ?? null;
		}
		// Check if moving an existing shift card
		else if (dragDropHandlers.movingShift) {
			staffMember = staffMembers.find(
				(s) => s._id === dragDropHandlers.movingShift?.userId,
			);

			if (staffMember) {
				classSchedule = staffMember.classSchedule ?? null;
				preferences = staffMember.preferences?.schedule ?? null;
			}
		}
		// Check if resizing an existing shift
		else if (resizeHandlers.resizingShift) {
			staffMember = staffMembers.find(
				(s) => s._id === resizeHandlers.resizingShift?.userId,
			);

			if (staffMember) {
				classSchedule = staffMember.classSchedule ?? null;
				preferences = staffMember.preferences?.schedule ?? null;
			}
		}

		// Return null if no staff member is being interacted with
		if (!staffMember) return null;

		// Return map of dayIndex -> BlockedTimeRange[]
		const rangesMap: Record<number, BlockedTimeRange[]> = {};

		for (let day = 0; day < 5; day++) {
			rangesMap[day] = getAllBlockedRanges(
				classSchedule ?? undefined,
				preferences ?? undefined,
				selectedSemester,
				day,
				semesterDates,
			);
		}

		return rangesMap;
	}, [
		dragDropHandlers.draggedStaff,
		dragDropHandlers.movingShift,
		resizeHandlers.resizingShift,
		staffMembers,
		selectedSemester,
		semesterDates,
	]);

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

		if (shift) {
			setSelectedShift(shift);
			setIsDialogOpen(true);
		}
	};

	const handleDayDragOver = (e: React.DragEvent, dayIndex: number) => {
		e.preventDefault();
		e.dataTransfer.dropEffect = dragDropHandlers.movingShift ? "move" : "copy";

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
		setIsPublishing(true);

		try {
			await publishSchedule({
				semester: selectedSemester,
				shifts: shifts.map((s) => ({
					userId: s.userId,
					dayOfWeek: s.dayOfWeek,
					startTime: s.startTime,
					endTime: s.endTime,
				})),
			});
			toast.success("Schedule published successfully!");
		} catch (error) {
			console.error("Failed to publish schedule:", error);
			toast.error("Failed to publish schedule");
		} finally {
			setIsPublishing(false);
		}
	};

	// Check if there are unpublished changes
	// Only compare the fields that are sent to the API: userId, dayOfWeek, startTime, endTime
	const hasUnpublishedChanges = useMemo(() => {
		// Quick length check
		if (shifts.length !== publishedShifts.length) {
			return true;
		}

		// Normalize both arrays to only include API-relevant fields
		const normalizeShift = (shift: Shift) => ({
			userId: shift.userId,
			dayOfWeek: shift.dayOfWeek,
			startTime: shift.startTime,
			endTime: shift.endTime,
		});

		const normalizedShifts = shifts.map(normalizeShift);
		const normalizedPublished = publishedShifts.map(normalizeShift);

		// Sort both arrays by a stable key for comparison
		const sortKey = (s: ReturnType<typeof normalizeShift>) =>
			`${s.userId}-${s.dayOfWeek}-${s.startTime}-${s.endTime}`;

		const sortedShifts = normalizedShifts.toSorted((a, b) =>
			sortKey(a).localeCompare(sortKey(b)),
		);

		const sortedPublished = normalizedPublished.toSorted((a, b) =>
			sortKey(a).localeCompare(sortKey(b)),
		);

		// Element-wise comparison
		for (let i = 0; i < sortedShifts.length; i++) {
			const a = sortedShifts[i];
			const b = sortedPublished[i];

			if (
				a.userId !== b.userId ||
				a.dayOfWeek !== b.dayOfWeek ||
				a.startTime !== b.startTime ||
				a.endTime !== b.endTime
			) {
				return true;
			}
		}

		return false;
	}, [shifts, publishedShifts]);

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
						hasUnpublishedChanges={hasUnpublishedChanges}
						onPublish={() => void handlePublish()}
						isPublishing={isPublishing}
					/>

					<div className="grid grid-cols-[280px_1fr] gap-6">
						<StaffSidebar
							staffMembers={staffMembers}
							shifts={shifts}
							onDragStart={dragDropHandlers.handleStaffDragStart}
							onDragEnd={dragDropHandlers.handleStaffDragEnd}
						/>

						<ScheduleGrid
							shifts={shifts}
							dropPreview={dragDropHandlers.dropPreview}
							movingShift={dragDropHandlers.movingShift}
							draggingShift={resizeHandlers.draggingShift}
							tempShift={resizeHandlers.tempShift}
							blockedRanges={blockedRanges}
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
				isOpen={isDialogOpen}
				onClose={() => setIsDialogOpen(false)}
			/>
		</div>
	);
}
