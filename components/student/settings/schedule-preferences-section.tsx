"use client";

import { LoadingRegion } from "@/components/ui/skeleton";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
	type DayOfWeek,
	type DayPreference,
	daysOfWeek,
	type PreferencesDraft,
	type SchedulePreferences,
	shownPreferences,
	unsavedDays,
} from "@/lib/schedule-preferences";
import { DayPreferenceEditor } from "./day-preference-editor";

function dayButtonClass(isSelected: boolean, hasPreferences: boolean) {
	if (isSelected) return "border-primary bg-primary/5";

	if (hasPreferences) return "border-warn/50 bg-warn-soft";

	return "border-border hover:border-muted-foreground/50";
}

export function SchedulePreferencesSection({
	savedPreferencesBySemester,
}: {
	savedPreferencesBySemester?: Record<string, SchedulePreferences>;
}) {
	const semesterData = useQuery(api.schedule.schedule.listSemesters, {});

	const updateSchedulePreferences = useMutation(
		api.users.updateSchedulePreferences,
	);

	const [unsavedDraft, setUnsavedDraft] = useState<PreferencesDraft>(null);

	const [selectedDay, setSelectedDay] = useState<DayOfWeek | null>(null);
	const [chosenSemester, setChosenSemester] = useState<string | null>(null);
	const [pendingSemester, setPendingSemester] = useState<string | null>(null);
	const [saveFailed, setSaveFailed] = useState(false);

	const semesters = semesterData?.semesters.map(({ semester }) => semester) ?? [];

	const selectedSemester =
		chosenSemester ?? semesterData?.defaultSemester ?? semesters.at(0) ?? "";

	const schedulePreferences = shownPreferences(
		savedPreferencesBySemester,
		unsavedDraft,
		selectedSemester,
	);

	const unsaved = unsavedDays(
		savedPreferencesBySemester?.[selectedSemester],
		schedulePreferences,
	);

	const leaveGuard = useLeaveGuard(unsaved.length > 0);

	const switchSemester = (semester: string) => {
		if (unsaved.length > 0) {
			setPendingSemester(semester);

			return;
		}

		setChosenSemester(semester);
	};

	const changeDay = (
		day: DayOfWeek,
		change: (preference: DayPreference) => DayPreference,
	) => {
		setUnsavedDraft({
			semester: selectedSemester,
			preferences: {
				...schedulePreferences,
				[day]: change(schedulePreferences[day]),
			},
		});
	};

	const handleSavePreferences = async () => {
		if (!selectedSemester) return;

		setSaveFailed(false);

		try {
			await updateSchedulePreferences({
				semester: selectedSemester,
				preferences: schedulePreferences,
			});
			setUnsavedDraft(null);
		} catch (error) {
			console.error(error);
			setSaveFailed(true);
		}
	};

	const content = (
		<div className="space-y-4 p-4">
			<SemesterPicker
				semesters={semesters}
				value={selectedSemester}
				onChange={switchSemester}
			/>

			<div className="grid grid-cols-5 gap-2">
				{daysOfWeek.map(({ key, short }) => (
					<DaySummaryButton
						key={key}
						shortLabel={short}
						preference={schedulePreferences[key]}
						isSelected={selectedDay === key}
						onClick={() => setSelectedDay(selectedDay === key ? null : key)}
					/>
				))}
			</div>

			{selectedDay && (
				<DayPreferenceEditor
					label={daysOfWeek.find((d) => d.key === selectedDay)?.label ?? ""}
					preference={schedulePreferences[selectedDay]}
					onChange={(change) => changeDay(selectedDay, change)}
				/>
			)}

			<SaveRow
				unsaved={unsaved}
				failed={saveFailed}
				disabled={!selectedSemester || unsaved.length === 0}
				onSave={() => void handleSavePreferences()}
			/>

			<DiscardChangesDialog
				open={pendingSemester !== null || leaveGuard.isHolding}
				description={`Your changes to ${unsaved.join(", ")} for ${selectedSemester} are not saved yet.`}
				onKeep={() => {
					setPendingSemester(null);
					leaveGuard.stay();
				}}
				onDiscard={() => {
					setUnsavedDraft(null);

					if (pendingSemester !== null) setChosenSemester(pendingSemester);

					setPendingSemester(null);
					leaveGuard.leave();
				}}
			/>
		</div>
	);

	return semesterData === undefined ? <LoadingRegion>{content}</LoadingRegion> : content;
}

function SemesterPicker({
	semesters,
	value,
	onChange,
}: {
	semesters: string[];
	value: string;
	onChange: (semester: string) => void;
}) {
	return (
		<div className="space-y-2">
			<Label htmlFor="preferences-semester" className="text-sm font-medium">
				Semester
			</Label>
			<Select value={value} onValueChange={onChange} disabled={semesters.length === 0}>
				<SelectTrigger id="preferences-semester" className="w-full sm:w-64">
					<SelectValue placeholder="Select semester" />
				</SelectTrigger>
				<SelectContent>
					{semesters.map((semester) => (
						<SelectItem key={semester} value={semester}>
							{semester}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}

function SaveRow({
	unsaved,
	failed,
	disabled,
	onSave,
}: {
	unsaved: string[];
	failed: boolean;
	disabled: boolean;
	onSave: () => void;
}) {
	const hasUnsaved = unsaved.length > 0;

	return (
		<div className="flex flex-wrap items-center justify-between gap-3 pt-2">
			<output className={hasUnsaved ? "text-sm font-medium text-warn" : "text-sm text-muted-foreground"}>
				{hasUnsaved ? `Unsaved changes to ${unsaved.join(", ")}` : "All changes saved"}
				{failed && <span className="block text-danger">Couldn&apos;t save. Try again.</span>}
			</output>
			<Button onClick={onSave} disabled={disabled}>
				Save preferences
			</Button>
		</div>
	);
}

function DiscardChangesDialog({
	open,
	description,
	onKeep,
	onDiscard,
}: {
	open: boolean;
	description: string;
	onKeep: () => void;
	onDiscard: () => void;
}) {
	return (
		<AlertDialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) onKeep();
			}}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Keep editing</AlertDialogCancel>
					<AlertDialogAction className="bg-danger text-surface hover:bg-danger/90" onClick={onDiscard}>
						Discard changes
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

function DaySummaryButton({
	shortLabel,
	preference,
	isSelected,
	onClick,
}: {
	shortLabel: string;
	preference: DayPreference;
	isSelected: boolean;
	onClick: () => void;
}) {
	const blockCount = preference.timeBlocks.length;
	const hasPreferences = preference.isFullDayOff || blockCount > 0;

	return (
		<button
			type="button"
			onClick={onClick}
			aria-pressed={isSelected}
			className={`min-w-0 rounded-lg border-2 px-1 py-3 text-center transition-all ${dayButtonClass(
				isSelected,
				hasPreferences,
			)}`}
		>
			<div className="text-sm font-medium mb-1">{shortLabel}</div>
			<div className="pending-text text-xs text-muted-foreground">
				{preference.isFullDayOff && (
					<span className="text-warn font-medium">Off</span>
				)}
				{!preference.isFullDayOff && blockCount > 0 && (
					<span className="text-warn font-medium">
						{blockCount} block
						{blockCount > 1 ? "s" : ""}
					</span>
				)}
				{!hasPreferences && <span>Open</span>}
			</div>
		</button>
	);
}
