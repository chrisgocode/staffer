"use client";

import { AlertTriangle, CircleX } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { formatTime } from "@/lib/date-utils";
import { QUARTER_HOURS, shiftSheetPreview } from "@/lib/people-view";
import type { SemesterDates } from "@/lib/schedule-conflict-utils";
import type { Shift, StaffMember } from "@/lib/types";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

const NEW_SHIFT = { dayOfWeek: 0, startTime: "10:00", endTime: "12:00" };

type Placement = Pick<Shift, "dayOfWeek" | "startTime" | "endTime">;

function TimeField({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: string;
	options: string[];
	onChange: (value: string) => void;
}) {
	const id = useId();

	return (
		<div className="grid gap-1.5">
			<label htmlFor={id} className="text-sm font-medium">
				{label}
			</label>
			<select
				id={id}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				className="min-h-11 rounded-md border bg-surface px-3 text-base"
			>
				{options.map((time) => (
					<option key={time} value={time}>
						{formatTime(time)}
					</option>
				))}
			</select>
		</div>
	);
}

export function ShiftSheet({
	initial,
	shift,
	staffMember,
	semester,
	shifts,
	onSave,
	onDelete,
	onClose,
}: {
	initial?: Placement;
	shift: Shift | null;
	staffMember: StaffMember;
	semester: { name: string; dates?: SemesterDates };
	shifts: Shift[];
	onSave: (placement: Placement) => void;
	onDelete: (shift: Shift) => void;
	onClose: () => void;
}) {
	const dayId = useId();
	const [placement, setPlacement] = useState<Placement>(shift ?? initial ?? NEW_SHIFT);

	const { problems, warnings } = shiftSheetPreview({
		shift: { userId: staffMember._id, ...placement },
		shiftId: shift?._id ?? null,
		staffMember,
		semester,
		shifts,
	});

	const set = (changes: Partial<Placement>) => setPlacement({ ...placement, ...changes });

	return (
		<ResponsiveSheet
			open
			title={shift ? `${staffMember.name}'s shift` : `New shift for ${staffMember.name}`}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			footer={
				<div className="flex gap-3">
					<Button
						className="min-h-11 flex-1"
						disabled={problems.length > 0}
						onClick={() => onSave(placement)}
					>
						{shift ? "Save shift" : "Add shift"}
					</Button>
					{shift && (
						<Button
							variant="outline"
							className="min-h-11 text-destructive"
							onClick={() => onDelete(shift)}
						>
							Delete shift
						</Button>
					)}
				</div>
			}
		>
			<div className="space-y-4">
				<div className="grid gap-1.5">
					<label htmlFor={dayId} className="text-sm font-medium">
						Day
					</label>
					<select
						id={dayId}
						value={placement.dayOfWeek}
						onChange={(event) => set({ dayOfWeek: Number(event.target.value) })}
						className="min-h-11 rounded-md border bg-surface px-3 text-base"
					>
						{DAYS.map((day, index) => (
							<option key={day} value={index}>
								{day}
							</option>
						))}
					</select>
				</div>
				<div className="grid grid-cols-2 gap-3">
					<TimeField
						label="Start"
						value={placement.startTime}
						options={QUARTER_HOURS.slice(0, -1)}
						onChange={(startTime) => set({ startTime })}
					/>
					<TimeField
						label="End"
						value={placement.endTime}
						options={QUARTER_HOURS.slice(1)}
						onChange={(endTime) => set({ endTime })}
					/>
				</div>
				<ul aria-live="polite" className="space-y-2 text-sm">
					{problems.map((problem) => (
						<li
							key={problem}
							className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-destructive"
						>
							<CircleX className="mt-0.5 size-4 shrink-0" aria-hidden />
							{problem}
						</li>
					))}
					{warnings.map((warning) => (
						<li
							key={warning}
							className="flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2 text-warn"
						>
							<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
							{warning}
						</li>
					))}
				</ul>
			</div>
		</ResponsiveSheet>
	);
}

export function shiftSheetTarget(value: string | null, shifts: Shift[]) {
	if (!value) return null;

	if (value.startsWith("new:")) {
		return { shift: null, userId: value.split(":")[1] };
	}

	const shift = shifts.find((item) => item._id === value);

	return shift ? { shift, userId: String(shift.userId) } : null;
}
