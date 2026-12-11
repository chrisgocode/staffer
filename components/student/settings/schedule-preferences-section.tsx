"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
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
import { DayPreferenceEditor } from "./day-preference-editor";
import {
	type DayOfWeek,
	type DayPreference,
	daysOfWeek,
	defaultSchedulePreferences,
	type SchedulePreferences,
} from "./schedule-preferences";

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

	const [unsavedDraft, setUnsavedDraft] = useState<{
		semester: string;
		preferences: SchedulePreferences;
	} | null>(null);

	const [selectedDay, setSelectedDay] = useState<DayOfWeek | null>(null);
	const [chosenSemester, setChosenSemester] = useState<string | null>(null);

	const semesters = semesterData?.semesters.map(({ semester }) => semester) ?? [];

	const selectedSemester =
		chosenSemester ?? semesterData?.defaultSemester ?? semesters.at(0) ?? "";

	const schedulePreferences =
		unsavedDraft?.semester === selectedSemester
			? unsavedDraft.preferences
			: (savedPreferencesBySemester?.[selectedSemester] ??
				defaultSchedulePreferences);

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

		try {
			await updateSchedulePreferences({
				semester: selectedSemester,
				preferences: schedulePreferences,
			});
			toast.success("Schedule preferences saved successfully!");
		} catch (error) {
			console.error(error);
			toast.error("Failed to save preferences. Please try again.");
		}
	};

	return (
		<div className="space-y-4 pt-6 border-t">
			<div className="flex items-center justify-between">
				<div className="space-y-2">
					<Label className="text-base font-semibold">
						Schedule Preferences
					</Label>
					<p className="text-sm text-muted-foreground">
						Mark days or times when you prefer not to work
					</p>
				</div>
				<div className="space-y-2">
					<Label
						htmlFor="preferences-semester"
						className="text-sm font-medium text-muted-foreground"
					>
						Semester
					</Label>
					<Select
						value={selectedSemester}
						onValueChange={setChosenSemester}
						disabled={semesters.length === 0}
					>
						<SelectTrigger id="preferences-semester" className="w-[180px]">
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
			</div>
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
					label={
						daysOfWeek.find((d) => d.key === selectedDay)?.label ?? ""
					}
					preference={schedulePreferences[selectedDay]}
					onChange={(change) => changeDay(selectedDay, change)}
				/>
			)}

			<div className="flex justify-end pt-4">
				<Button
					onClick={() => void handleSavePreferences()}
					disabled={!selectedSemester}
				>
					Save Preferences
				</Button>
			</div>
		</div>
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
			className={`p-4 rounded-lg border-2 transition-all text-left ${dayButtonClass(
				isSelected,
				hasPreferences,
			)}`}
		>
			<div className="text-sm font-medium mb-1">{shortLabel}</div>
			<div className="text-xs text-muted-foreground">
				{preference.isFullDayOff && (
					<span className="text-warn font-medium">Off</span>
				)}
				{!preference.isFullDayOff && blockCount > 0 && (
					<span className="text-warn font-medium">
						{blockCount} block
						{blockCount > 1 ? "s" : ""}
					</span>
				)}
				{!hasPreferences && <span>Available</span>}
			</div>
		</button>
	);
}
