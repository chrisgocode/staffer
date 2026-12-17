"use client";

import { useQuery } from "convex/react";
import { type ComponentProps, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { undoLabel } from "@/components/ui/sonner";
import { StaffSearch } from "./StaffSearch";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useDraftActions } from "@/hooks/use-draft-actions";
import { useScheduleData } from "@/hooks/use-schedule-data";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import { useScheduleDraft } from "@/hooks/use-schedule-draft";
import { useScheduleInteraction } from "@/hooks/use-schedule-interaction";
import { useSchedulePointer } from "@/hooks/use-schedule-pointer";
import { formatTime, formatTimeRange } from "@/lib/date-utils";
import { WEEKDAYS, weeklyComparisons } from "@/lib/people-view";
import { blockedRangesByWeekday } from "@/lib/schedule-conflict-utils";
import { summarizeDraft } from "@/lib/schedule-draft";
import { usePhone } from "@/hooks/use-phone";
import { createStaffSearch } from "@/lib/staff-search";
import { scheduleEditorView } from "@/lib/schedule-editor-view";
import { gridViewOf } from "@/lib/schedule-interaction";
import type { Shift, StaffMember } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CoverageHeat } from "./CoverageHeat";
import { DraftBar } from "./DraftBar";
import { ScheduleEditorPlaceholder } from "./ScheduleEditorPlaceholder";
import { ScheduleGrid } from "./ScheduleGrid";
import { ScheduleHeader } from "./ScheduleHeader";
import { DayLanes } from "./DayLanes";
import { PeopleView } from "./PeopleView";
import { ShiftSheet, shiftSheetTarget } from "./ShiftSheet";
import { StaffFocus, useStaffFocus } from "./StaffFocus";
import { StaffSidebar } from "./StaffSidebar";

function useEditedSemester() {
	const semesterData = useQuery(api.schedule.schedule.listSemesters);
	const [chosenSemester, setChosenSemester] = useState<string | null>(null);

	const openingSemester = semesterData?.defaultSemester ?? semesterData?.semesters[0]?.semester;

	if (chosenSemester === null && openingSemester) {
		setChosenSemester(openingSemester);
	}

	return {
		semesterData,
		semesterNames: semesterData?.semesters.map((item) => item.semester) ?? [],
		selectedSemester: chosenSemester ?? openingSemester ?? "",
		setChosenSemester,
	};
}

export function StaffScheduleCalendar() {
	const phone = usePhone();
	const [collapsed, setCollapsed] = useState(false);

	const { semesterData, semesterNames, selectedSemester, setChosenSemester } = useEditedSemester();

	const [raisedShiftId, setRaisedShiftId] = useState<string | null>(null);

	const shiftSheet = useSheetUrl("shift");

	const [phoneView, setPhoneView] = useState<"People" | "Day" | "Coverage">("People");

	const [laneFocus, setLaneFocus] = useState<{ day: number; time: string; note: string } | null>(
		null,
	);

	const [laneDay, setLaneDay] = useState(0);

	const semesterDates = semesterData?.semesters.find((item) => item.semester === selectedSemester);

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

	const { search, setSearch, matches, noMatch } = useStaffSearch(staffMembers);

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

		return editedShifts.map((s) => (s._id === raisedShiftId ? { ...s, zIndex: maxZ + 1 } : s));
	}, [editedShifts, raisedShiftId]);

	const comparisons = useMemo(
		() => weeklyComparisons(staffMembers, editedShifts),
		[staffMembers, editedShifts],
	);

	const { isPublishing, publish, discard } = useDraftActions({
		semester: selectedSemester,
		publishDraft,
		discardDraft,
	});

	const store = useScheduleInteraction();
	const { interaction } = store;

	const latest = useRef({ shifts, setShifts });

	useEffect(() => {
		latest.current = { shifts, setShifts };
	}, [shifts, setShifts]);

	const handleShiftTap = (shiftId: string) => {
		setRaisedShiftId(shiftId);
		shiftSheet.openSheet(shiftId);
	};

	const focus = useStaffFocus(staffMembers);

	const pointer = useSchedulePointer({
		store,
		shifts,
		onShiftsChange: setShifts,
		onShiftTap: handleShiftTap,
		onStaffTap: focus.select,
		staffMembers,
		semesterDates,
	});

	const staffMember = focus.availableFor(interaction.staffMember);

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
		shiftSheet.closeSheet();
		toast("Shift deleted", {
			description: `${shift.userName} · ${formatTimeRange(shift.startTime, shift.endTime)}`,
			action: {
				label: undoLabel,
				onClick: () => latest.current.setShifts([...latest.current.shifts, shift]),
			},
		});
	};

	const sheetTarget = shiftSheetTarget(shiftSheet.value, shifts);

	const sheetStaffMember = staffMembers.find((member) => member._id === sheetTarget?.userId);

	const handleSaveShift = (placement: Pick<Shift, "dayOfWeek" | "startTime" | "endTime">) => {
		if (sheetTarget?.shift) {
			const { _id } = sheetTarget.shift;

			setShifts(shifts.map((s) => (s._id === _id ? { ...s, ...placement } : s)));
		} else if (sheetStaffMember) {
			setShifts([
				...shifts,
				{
					// oxlint-disable-next-line typescript/no-unsafe-type-assertion
					_id: `temp-sheet-${Date.now()}` as Shift["_id"],
					userId: sheetStaffMember._id,
					userName: sheetStaffMember.name,
					color: sheetStaffMember.color,
					zIndex: shifts.length + 1,
					...placement,
				},
			]);
		}

		shiftSheet.closeSheet();
	};

	const summary = summarizeDraft(shifts, publishedShifts);

	if (editorView.status !== "ready") {
		return <ScheduleEditorPlaceholder view={editorView} />;
	}

	return (
		<div className="w-full min-w-0 bg-background">
			<Card className="w-full min-w-0 border-border py-0 max-md:border-0 max-md:bg-transparent max-md:shadow-none">
				<div className="min-w-0 space-y-4 md:p-4">
					<ScheduleHeader
						selectedSemester={selectedSemester}
						semesters={semesterNames}
						onSemesterChange={setChosenSemester}
						note={editorView.headerNote}
						controls={editorView.headerControls}
						isLocked={isPublishing || isSaving}
						actions={
							<Button
								className="hidden md:flex"
								variant="outline"
								aria-expanded={!collapsed}
								onClick={() => setCollapsed(!collapsed)}
							>
								{collapsed ? "Show staff" : "Hide staff"}
							</Button>
						}
					/>

					<DraftBar
						summary={summary}
						draft={draft}
						isSaving={isSaving}
						isPublishing={isPublishing}
						onPublish={() => void publish()}
						onDiscard={() => void discard()}
					/>

					{phone ? (
						<div className="space-y-4 md:hidden">
							<fieldset
								aria-label="Editor view"
								className="sticky top-14 z-10 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
							>
								{(["People", "Day", "Coverage"] as const).map((view) => (
									<button
										key={view}
										type="button"
										aria-pressed={phoneView === view}
										onClick={() => {
											setLaneFocus(null);
											setPhoneView(view);
										}}
										className={cn(
											"min-h-11 rounded-md text-sm font-medium",
											phoneView === view ? "bg-surface shadow-sm" : "text-muted-foreground",
										)}
									>
										{view}
									</button>
								))}
							</fieldset>
							{phoneView === "People" && (
								<>
									<StaffSearch value={search} onChange={setSearch} />
									{noMatch ? (
										<EmptySearch />
									) : (
										<PeopleView
											comparisons={comparisons}
											staffMembers={matches}
											shifts={shifts}
											onOpenShift={(shift) => shiftSheet.openSheet(shift._id)}
											onAddShift={(member) => shiftSheet.openSheet(`new:${member._id}`)}
										/>
									)}
								</>
							)}
							{phoneView === "Coverage" && (
								<CoverageHeat
									shifts={shifts}
									onPick={(day, time, count) => {
										const when = `${WEEKDAYS[day]} at ${formatTime(time)}`;

										setLaneDay(day);
										setLaneFocus({
											day,
											time,
											note:
												count === 0 ? `No one is scheduled ${when}` : `${count} scheduled ${when}`,
										});
										setPhoneView("Day");
									}}
								/>
							)}
							{phoneView === "Day" && (
								<DayLanes
									day={laneDay}
									onDayChange={setLaneDay}
									staffMembers={staffMembers}
									shifts={shifts}
									semester={{ name: selectedSemester, dates: semesterDates }}
									// oxlint-disable-next-line typescript/no-unsafe-type-assertion
									newShiftId={() => `temp-lane-${Date.now()}` as Shift["_id"]}
									onChange={setShifts}
									onOpenShift={(shift) => shiftSheet.openSheet(shift._id)}
									onAddShift={(member) => shiftSheet.openSheet(`new:${member._id}`)}
									focus={laneFocus}
								/>
							)}
						</div>
					) : (
						<StaffFocus.Provider value={focus}>
							<DesktopEditor
								roster={staffMembers}
								collapsed={collapsed}
								comparisons={comparisons}
								search={search}
								onSearch={setSearch}
								noMatch={noMatch}
								staffMembers={matches}
								shifts={shifts}
								onPointerDown={pointer.startStaffDrag}
								onAddShift={(member) => shiftSheet.openSheet(`new:${member._id}`)}
								trackerProps={pointer.trackerProps}
							>
								<ScheduleGrid
									onOpen={handleShiftTap}
									shifts={shifts}
									{...gridViewOf(interaction)}
									blockedRanges={blockedRangesOfInteractingStaffMember}
									containerRef={pointer.containerRef}
									onShiftPointerDown={pointer.startShiftPress}
									onResizePointerDown={pointer.startResize}
								/>
							</DesktopEditor>
						</StaffFocus.Provider>
					)}
				</div>
			</Card>

			{sheetTarget && sheetStaffMember && (
				<ShiftSheet
					key={shiftSheet.value}
					shift={sheetTarget.shift}
					staffMember={sheetStaffMember}
					semester={{ name: selectedSemester, dates: semesterDates }}
					shifts={shifts}
					onSave={handleSaveShift}
					onDelete={handleDeleteShift}
					onClose={shiftSheet.closeSheet}
				/>
			)}
		</div>
	);
}

function useStaffSearch(staffMembers: StaffMember[]) {
	const [search, setSearch] = useState("");
	const searchStaff = useMemo(() => createStaffSearch(staffMembers), [staffMembers]);
	const matches = useMemo(() => searchStaff(search), [searchStaff, search]);
	const noMatch = search.trim().length > 0 && matches.length === 0;

	return { search, setSearch, matches, noMatch };
}

function EmptySearch() {
	return <output className="p-3 text-sm text-muted-foreground">No matching staff</output>;
}

function DesktopEditor({
	collapsed,
	search,
	onSearch,
	noMatch,
	children,
	trackerProps,
	...sidebar
}: ComponentProps<typeof StaffSidebar> & {
	collapsed: boolean;
	search: string;
	onSearch: (query: string) => void;
	noMatch: boolean;
	children: ReactNode;
	trackerProps: ReturnType<typeof useSchedulePointer>["trackerProps"];
}) {
	return (
		<div
			className={cn(
				"hidden min-w-0 gap-4 md:grid",
				!collapsed && "md:grid-cols-[15rem_minmax(0,1fr)]",
			)}
			{...trackerProps}
		>
			{!collapsed && (
				<aside className="min-w-0 space-y-3">
					<StaffSearch value={search} onChange={onSearch} />
					{noMatch ? <EmptySearch /> : <StaffSidebar {...sidebar} />}
				</aside>
			)}
			{children}
		</div>
	);
}
