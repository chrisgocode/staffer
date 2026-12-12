"use client";

import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useDraftActions } from "@/hooks/use-draft-actions";
import { useScheduleData } from "@/hooks/use-schedule-data";
import { useScheduleDraft } from "@/hooks/use-schedule-draft";
import { useScheduleInteraction } from "@/hooks/use-schedule-interaction";
import { useSchedulePointer } from "@/hooks/use-schedule-pointer";
import { blockedRangesByWeekday } from "@/lib/schedule-conflict-utils";
import { summarizeDraft } from "@/lib/schedule-draft";
import { scheduleEditorView } from "@/lib/schedule-editor-view";
import { gridViewOf } from "@/lib/schedule-interaction";
import type { Shift } from "@/lib/types";
import { CopyScheduleSheet } from "./CopyScheduleSheet";
import { DraftBar } from "./DraftBar";
import { ScheduleEditorPlaceholder } from "./ScheduleEditorPlaceholder";
import { ScheduleGrid } from "./ScheduleGrid";
import { ScheduleHeader } from "./ScheduleHeader";
import { ShiftDetailsDialog } from "./ShiftDetailsDialog";
import { StaffSidebar } from "./StaffSidebar";

function useEditedSemester() {
	const semesterData = useQuery(api.schedule.schedule.listSemesters);
	const [chosenSemester, setChosenSemester] = useState<string | null>(null);

	const openingSemester =
		semesterData?.defaultSemester ?? semesterData?.semesters[0]?.semester;

	if (chosenSemester === null && openingSemester) {
		setChosenSemester(openingSemester);
	}

	return {
		semesterData,
		selectedSemester: chosenSemester ?? openingSemester ?? "",
		setChosenSemester,
	};
}

export function StaffScheduleCalendar() {
	const { semesterData, selectedSemester, setChosenSemester } =
		useEditedSemester();

	const [raisedShiftId, setRaisedShiftId] = useState<string | null>(null);

	const [selectedShift, setSelectedShift] = useState<Shift | null>(null);

	const [isCopying, setIsCopying] = useState(false);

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

	const store = useScheduleInteraction();
	const { interaction } = store;

	const handleShiftTap = (shiftId: string) => {
		setRaisedShiftId(shiftId);
		const shift = shifts.find((s) => s._id === shiftId);

		if (shift) setSelectedShift(shift);
	};

	const pointer = useSchedulePointer({
		store,
		shifts,
		onShiftsChange: setShifts,
		onShiftTap: handleShiftTap,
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

	const handleDeleteShift = (shift: Shift) => {
		setShifts(shifts.filter((s) => s._id !== shift._id));
		setSelectedShift(null);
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
						onCopy={() => setIsCopying(true)}
					/>

					<DraftBar
						summary={summary}
						draft={draft}
						isSaving={isSaving}
						isPublishing={isPublishing}
						onPublish={() => void publish()}
						onDiscard={() => void discard()}
					/>

					<div
						className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]"
						{...pointer.trackerProps}
					>
						<StaffSidebar
							staffMembers={staffMembers}
							shifts={shifts}
							onPointerDown={pointer.startStaffDrag}
						/>

						<ScheduleGrid
							shifts={shifts}
							{...gridViewOf(interaction)}
							blockedRanges={blockedRangesOfInteractingStaffMember}
							containerRef={pointer.containerRef}
							onShiftPointerDown={pointer.startShiftPress}
							onResizePointerDown={pointer.startResize}
						/>
					</div>
				</div>
			</Card>

			{isCopying && (
				<CopyScheduleSheet
					semester={selectedSemester}
					semesters={semesterData?.semesters.map((item) => item.semester) ?? []}
					replacedShifts={shifts.length}
					onClose={() => setIsCopying(false)}
				/>
			)}

			<ShiftDetailsDialog
				shift={selectedShift}
				isOpen={selectedShift !== null}
				onClose={() => setSelectedShift(null)}
				onDelete={handleDeleteShift}
			/>
		</div>
	);
}
