"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useWorkspace, ViewPicker, WorkspaceToolbar } from "./WorkspaceToolbar";
import { useCoverageStrip } from "./CoverageStrip";

import { useQuery } from "convex/react";
import { type ComponentProps, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { undoLabel } from "@/components/ui/sonner";
import { StaffSearch } from "./StaffSearch";

import { Card } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useDraftActions } from "@/hooks/use-draft-actions";
import { useScheduleData } from "@/hooks/use-schedule-data";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import { useScheduleDraft } from "@/hooks/use-schedule-draft";
import { useScheduleInteraction } from "@/hooks/use-schedule-interaction";
import { useSchedulePointer } from "@/hooks/use-schedule-pointer";
import { formatTimeRange } from "@/lib/date-utils";
import { weeklyComparisons } from "@/lib/people-view";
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
import { useSlot, SlotPicker, ResizeStatus } from "./WeekEditing";
import { StaffSidebar } from "./StaffSidebar";

const CalendarWeek = dynamic(() => import("./CalendarWeek"), { ssr: false });
const CalendarDay = dynamic(() => import("./CalendarDay"), { ssr: false });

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
	const prototype = useSearchParams().get("calendar") === "fullcalendar";
	const [collapsed, setCollapsed] = useState(false);

	const { semesterData, semesterNames, selectedSemester, setChosenSemester } = useEditedSemester();

	const [raisedShiftId, setRaisedShiftId] = useState<string | null>(null);

	const shiftSheet = useSheetUrl("shift");

	const workspace = useWorkspace(phone);
	const strip = useCoverageStrip();
	const { view, openDay, laneDay, setLaneDay, laneFocus } = workspace;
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
		undo,
		clearHistory,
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

	const slot = useSlot(focus.member, shiftSheet.openSheet);
	useEditingKeys(pointer.cancel, undo, isPublishing, workspace.setFullscreen);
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
				onClick: () => {
					const current = latest.current;

					if (!current.shifts.some((s) => s._id === shift._id))
						current.setShifts([...current.shifts, shift]);
				},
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
		<div
			data-fullscreen={workspace.fullscreen}
			className="group/editor min-h-0 flex-1 w-full min-w-0 bg-background md:data-[fullscreen=true]:fixed md:data-[fullscreen=true]:inset-0 md:data-[fullscreen=true]:z-[41] md:data-[fullscreen=true]:overflow-auto md:data-[fullscreen=true]:overscroll-contain"
		>
			<Card className="md:has-[[data-week-editor]]:h-full w-full min-w-0 border-border py-0 max-md:border-0 max-md:bg-transparent max-md:shadow-none">
				<div className="min-w-0 space-y-4 md:p-4 md:has-[[data-week-editor]]:flex md:flex-col md:min-h-0 md:flex-1">
					<ScheduleHeader
						selectedSemester={selectedSemester}
						semesters={semesterNames}
						onSemesterChange={setChosenSemester}
						note={editorView.headerNote}
						controls={editorView.headerControls}
						isLocked={isPublishing || isSaving}
						actions={
							<WorkspaceToolbar
								strip={strip}
								workspace={workspace}
								collapsed={collapsed}
								toggle={() => setCollapsed(!collapsed)}
							/>
						}
					/>
					<DraftBar
						summary={summary}
						draft={draft}
						isSaving={isSaving}
						isPublishing={isPublishing}
						onPublish={() => {
							clearHistory();
							void publish();
						}}
						onDiscard={() => {
							clearHistory();
							void discard();
						}}
					/>

					{view !== "Week" ? (
						<div className="space-y-4 md:has-[[data-week-editor]]:flex md:has-[[data-week-editor]]:min-h-0 md:has-[[data-week-editor]]:flex-1 md:has-[[data-week-editor]]:flex-col">
							<ViewPicker workspace={workspace} />
							{view === "People" && (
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
							{view === "Coverage" && (
								<CoverageHeat shifts={shifts} onPick={workspace.pickCoverage} />
							)}
							{view === "Day" && (
								<DayView
									prototype={prototype}
									day={laneDay}
									onDayChange={setLaneDay}
									staffMembers={staffMembers}
									shifts={shifts}
									semester={{ name: selectedSemester, dates: semesterDates }}
									onChange={setShifts}
									onOpenShift={(shift) => shiftSheet.openSheet(shift._id)}
									onAddShift={(member) => shiftSheet.openSheet(`new:${member._id}`)}
									onSlot={(member, index, end = index + 4) =>
										slot.pick(member, { day: laneDay, index, end })
									}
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
								prototype={prototype}
								onPointerDown={pointer.startStaffDrag}
								onAddShift={(member) => shiftSheet.openSheet(`new:${member._id}`)}
								trackerProps={pointer.trackerProps}
							>
								{prototype ? (
									<CalendarWeek
										staff={staffMembers}
										shifts={shifts}
										semester={{ name: selectedSemester, dates: semesterDates }}
										onChange={setShifts}
										onSlot={slot.open}
										onOpen={handleShiftTap}
										onDay={openDay}
										strip={strip}
										pick={workspace.pickCoverage}
									/>
								) : (
									<ScheduleGrid
										onSlot={slot.open}
										strip={strip}
										pick={workspace.pickCoverage}
										onDay={openDay}
										onOpen={handleShiftTap}
										shifts={shifts}
										{...gridViewOf(interaction)}
										blockedRanges={blockedRangesOfInteractingStaffMember}
										containerRef={pointer.containerRef}
										onShiftPointerDown={pointer.startShiftPress}
										onResizePointerDown={pointer.startResize}
									/>
								)}
							</DesktopEditor>
						</StaffFocus.Provider>
					)}
				</div>
			</Card>

			<SlotPicker slot={slot} staff={staffMembers} />
			<ResizeStatus interaction={interaction} shifts={shifts} />
			{sheetTarget && sheetStaffMember && (
				<ShiftSheet
					initial={slot.initial(shiftSheet.value)}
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

function DayView({
	prototype,
	onSlot,
	...lanes
}: Omit<ComponentProps<typeof DayLanes>, "newShiftId"> & {
	prototype: boolean;
	onSlot: (member: StaffMember, index: number, end?: number) => void;
}) {
	const phone = usePhone();

	if (prototype && !phone)
		return (
			<CalendarDay
				{...lanes}
				staff={lanes.staffMembers}
				focus={lanes.focus ?? null}
				onOpen={(id) => {
					const shift = lanes.shifts.find((s) => s._id === id);

					if (shift) lanes.onOpenShift(shift);
				}}
				onSlot={onSlot}
			/>
		);

	return (
		<DayLanes
			{...lanes}
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			newShiftId={() => `temp-lane-${Date.now()}` as Shift["_id"]}
		/>
	);
}

function EmptySearch() {
	return <output className="p-3 text-sm text-muted-foreground">No matching staff</output>;
}

function DesktopEditor({
	prototype,
	onPointerDown,
	collapsed,
	search,
	onSearch,
	noMatch,
	children,
	trackerProps,
	...sidebar
}: ComponentProps<typeof StaffSidebar> & {
	prototype: boolean;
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
				"hidden min-w-0 min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 md:grid",
				!collapsed && "md:grid-cols-[15rem_minmax(0,1fr)]",
			)}
			data-week-editor=""
			{...trackerProps}
		>
			{!collapsed && (
				<aside className="flex min-h-0 min-w-0 flex-col gap-3">
					<StaffSearch value={search} onChange={onSearch} />
					{noMatch ? (
						<EmptySearch />
					) : (
						<StaffSidebar {...sidebar} onPointerDown={prototype ? undefined : onPointerDown} />
					)}
				</aside>
			)}
			{children}
		</div>
	);
}

function useEditingKeys(
	cancel: () => boolean,
	undo: () => void,
	locked: boolean,
	setFullscreen: (active: boolean) => void,
) {
	useEffect(() => {
		function key(event: KeyboardEvent) {
			if (event.key === "Escape" && cancel()) {
				event.preventDefault();

				return;
			}

			if (
				event.key === "Escape" &&
				!event.defaultPrevented &&
				!document.querySelector('[role="dialog"],[role="alertdialog"],[role="listbox"]')
			) {
				setFullscreen(false);
				event.preventDefault();

				return;
			}

			if (
				locked ||
				event.defaultPrevented ||
				event.shiftKey ||
				event.key.toLowerCase() !== "z" ||
				!(event.ctrlKey || event.metaKey)
			)
				return;

			if (
				document.querySelector('[role="dialog"],[role="alertdialog"]') ||
				document.activeElement?.closest("input,textarea,select,[contenteditable]")
			)
				return;
			event.preventDefault();
			undo();
		}

		window.addEventListener("keydown", key);

		return () => window.removeEventListener("keydown", key);
	}, [cancel, undo, locked, setFullscreen]);
}
