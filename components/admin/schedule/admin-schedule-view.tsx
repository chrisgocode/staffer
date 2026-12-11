"use client";

import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useDraftActions } from "@/hooks/use-draft-actions";
import { useScheduleData } from "@/hooks/use-schedule-data";
import { useScheduleDraft } from "@/hooks/use-schedule-draft";
import { useScheduleInteraction } from "@/hooks/use-schedule-interaction";
import { useShiftDragDrop } from "@/hooks/use-shift-drag-drop";
import { useShiftResize } from "@/hooks/use-shift-resize";
import { blockedRangesByWeekday } from "@/lib/schedule-conflict-utils";
import { summarizeDraft } from "@/lib/schedule-draft";
import { scheduleEditorView } from "@/lib/schedule-editor-view";
import { gridViewOf } from "@/lib/schedule-interaction";
import type { Shift } from "@/lib/types";
import { DraftBar } from "./DraftBar";
import { ScheduleEditorPlaceholder } from "./ScheduleEditorPlaceholder";
import { ScheduleGrid } from "./ScheduleGrid";
import { ScheduleHeader } from "./ScheduleHeader";
import { ShiftDetailsDialog } from "./ShiftDetailsDialog";
import { StaffSidebar } from "./StaffSidebar";

export function StaffScheduleCalendar() {
	const semesterData = useQuery(api.schedule.schedule.listSemesters);
	const [chosenSemester, setChosenSemester] = useState<string | null>(null);

	const [raisedShiftId, setRaisedShiftId] = useState<string | null>(null);

	const [selectedShift, setSelectedShift] = useState<Shift | null>(null);

	const selectedSemester =
		chosenSemester ??
		semesterData?.defaultSemester ??
		semesterData?.semesters[0]?.semester ??
		"";

	const semesterDates = semesterData?.semesters.find(
		(item) => item.semester === selectedSemester,
	);

	const {
		scheduleData,
		draftData,
		staffData,
		publishedShifts,
		draft,
		staffMembers,
		saveDraft,
		publishDraft,
		discardDraft,
	} = useScheduleData(selectedSemester);

	const editorView = scheduleEditorView({
		semesters: semesterData?.semesters,
		schedule: scheduleData,
		draft: draftData,
		staff: staffData,
	});

	const {
		shifts: editedShifts,
		editShifts: setShifts,
		isSaving,
	} = useScheduleDraft({
		semester: selectedSemester,
		serverShifts: draft?.shifts ?? publishedShifts,
		saveDraft,
	});

	const shifts = useMemo(() => {
		const maxZ = Math.max(0, ...editedShifts.map((s) => s.zIndex));

		return editedShifts.map((s) =>
			s._id === raisedShiftId ? { ...s, zIndex: maxZ + 1 } : s,
		);
	}, [editedShifts, raisedShiftId]);

	const { isPublishing, publish, discard } = useDraftActions({
		semester: selectedSemester,
		publishDraft,
		discardDraft,
	});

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

	const handleShiftClick = (shiftId: string) => {
		setRaisedShiftId(shiftId);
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
		setShifts(shifts.filter((s) => s._id !== shiftId));
	};

	const summary = summarizeDraft(shifts, publishedShifts);

	if (editorView.status !== "ready") {
		return <ScheduleEditorPlaceholder view={editorView} />;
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
						note={editorView.headerNote}
						controls={editorView.headerControls}
						isLocked={isPublishing || isSaving}
					/>

					<DraftBar
						summary={summary}
						draft={draft}
						isSaving={isSaving}
						isPublishing={isPublishing}
						onPublish={() => void publish()}
						onDiscard={() => void discard()}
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
