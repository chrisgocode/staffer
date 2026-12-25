"use client";

import dynamic from "next/dynamic";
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
import { formatTimeRange } from "@/lib/date-utils";
import { scheduledPeople, weeklyComparisons } from "@/lib/people-view";
import { summarizeDraft } from "@/lib/schedule-draft";
import { usePhone } from "@/hooks/use-phone";
import { createStaffSearch } from "@/lib/staff-search";
import { scheduleEditorView } from "@/lib/schedule-editor-view";
import type { Shift, StaffMember } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CoverageHeat } from "./CoverageHeat";
import { DraftBar } from "./DraftBar";
import { CalendarSkeleton, ScheduleEditorPlaceholder } from "./ScheduleEditorPlaceholder";
import { ScheduleHeader } from "./ScheduleHeader";
import { DayLanes } from "./DayLanes";
import { PeopleView } from "./PeopleView";
import { ShiftSheet, shiftSheetTarget } from "./ShiftSheet";
import { StaffFocus, useStaffFocus } from "./StaffFocus";
import { useSlot, SlotPicker } from "./WeekEditing";
import { StaffSidebar } from "./StaffSidebar";

const CalendarWeek = dynamic(() => import("./CalendarWeek"), {
	ssr: false,
	loading: () => <CalendarSkeleton />,
});

const CalendarDay = dynamic(() => import("./CalendarDay"), {
	ssr: false,
	loading: () => (
		<div data-week-editor="" className="flex min-h-0 flex-1 flex-col">
			<CalendarSkeleton />
		</div>
	),
});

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

	const shiftSheet = useSheetUrl("shift");

	const workspace = useWorkspace(phone);
	const strip = useCoverageStrip();
	const { view, openDay, laneDay, setLaneDay, laneFocus } = workspace;

	const semester = useMemo(
		() => ({
			name: selectedSemester,
			dates: semesterData?.semesters.find((item) => item.semester === selectedSemester),
		}),
		[semesterData, selectedSemester],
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
		shifts,
		editShifts: setShifts,
		undo,
		clearHistory,
		isSaving,
	} = useScheduleDraft({
		semester: selectedSemester,
		serverShifts: draft?.shifts ?? publishedShifts,
		saveDraft,
	});

	const people = useMemo(() => scheduledPeople(staffMembers, shifts), [staffMembers, shifts]);
	const { search, setSearch, matches, noMatch } = useStaffSearch(people);

	const comparisons = useMemo(
		() => weeklyComparisons(staffMembers, shifts),
		[staffMembers, shifts],
	);

	const { isPublishing, publish, discard } = useDraftActions({
		semester: selectedSemester,
		publishDraft,
		discardDraft,
	});

	const latest = useRef({ shifts, setShifts });

	useEffect(() => {
		latest.current = { shifts, setShifts };
	}, [shifts, setShifts]);

	const focus = useStaffFocus(staffMembers);
	const slot = useSlot(focus.member, shiftSheet.openSheet);
	useEditingKeys(undo, isPublishing, workspace.setFullscreen);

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

	const sheetStaffMember = people.find((member) => member._id === sheetTarget?.userId);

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
									day={laneDay}
									onDayChange={setLaneDay}
									staffMembers={people}
									shifts={shifts}
									semester={semester}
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
								staffMembers={matches}
								shifts={shifts}
								onAddShift={(member) => shiftSheet.openSheet(`new:${member._id}`)}
							>
								<CalendarWeek
									staff={people}
									shifts={shifts}
									semester={semester}
									onChange={setShifts}
									onSlot={slot.open}
									onOpen={shiftSheet.openSheet}
									onDay={openDay}
									strip={strip}
									pick={workspace.pickCoverage}
								/>
							</DesktopEditor>
						</StaffFocus.Provider>
					)}
				</div>
			</Card>

			<SlotPicker slot={slot} staff={staffMembers} />
			{sheetTarget && sheetStaffMember && (
				<ShiftSheet
					initial={slot.initial(shiftSheet.value)}
					key={shiftSheet.value}
					shift={sheetTarget.shift}
					staffMember={sheetStaffMember}
					semester={semester}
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
	onSlot,
	...lanes
}: Omit<ComponentProps<typeof DayLanes>, "newShiftId"> & {
	onSlot: (member: StaffMember, index: number, end?: number) => void;
}) {
	const phone = usePhone();

	if (!phone)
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
	collapsed,
	search,
	onSearch,
	children,
	...sidebar
}: ComponentProps<typeof StaffSidebar> & {
	collapsed: boolean;
	search: string;
	onSearch: (query: string) => void;
	children: ReactNode;
}) {
	const noMatch =
		search.trim().length > 0 && sidebar.staffMembers.every((member) => member.lostAccess);

	return (
		<div
			className={cn(
				"hidden min-w-0 min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 md:grid",
				!collapsed && "md:grid-cols-[15rem_minmax(0,1fr)]",
			)}
			data-week-editor=""
		>
			{!collapsed && (
				<aside className="flex min-h-0 min-w-0 flex-col gap-3">
					<StaffSearch value={search} onChange={onSearch} />
					{noMatch ? <EmptySearch /> : <StaffSidebar {...sidebar} />}
				</aside>
			)}
			{children}
		</div>
	);
}

function useEditingKeys(
	undo: () => void,
	locked: boolean,
	setFullscreen: (active: boolean) => void,
) {
	useEffect(() => {
		function key(event: KeyboardEvent) {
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
	}, [undo, locked, setFullscreen]);
}
