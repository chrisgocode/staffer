"use client";

import { Edit2, Plus, Trash2, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatTime } from "@/lib/date-utils";
import { getInitialsFromName } from "@/lib/name-util";
import type { Event } from "@/lib/types";

export type DraftTimeslot = { id: string; startTime: string; endTime: string };

export function emptyTimeslot(): DraftTimeslot {
	return { id: crypto.randomUUID(), startTime: "", endTime: "" };
}

const signupStatusVariant = {
	SCHEDULED: "default",
	PENDING: "destructive",
} as const;

const MAX_TIMESLOTS = 2;

export function submitLabel(isEditing: boolean, isFull: boolean) {
	if (isEditing) return "Update Signup";

	return isFull ? "Event Full" : "Sign Up for Event";
}

function statusLabel(status: string) {
	return status.charAt(0).toUpperCase() + status.slice(1);
}

function timeRange(slot: { startTime: string; endTime: string }) {
	return `${formatTime(slot.startTime)} - ${formatTime(slot.endTime)}`;
}

type RosterSignup = {
	_id: string;
	studentId: string;
	studentName: string;
	studentImageUrl?: string;
	status: keyof typeof signupStatusVariant;
	timeslots: Array<{ startTime: string; endTime: string }>;
};

export function EventRoster({
	signups,
	currentUserId,
}: {
	signups: RosterSignup[];
	currentUserId: string | undefined;
}) {
	return (
		<div className="pt-4 border-t space-y-3">
			<div className="flex items-center justify-between">
				<h4 className="text-sm font-medium">
					Students Signed Up ({signups.length})
				</h4>
			</div>
			{signups.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					No students have signed up yet.
				</p>
			) : (
				<ul className="space-y-2">
					{signups.map((s) => (
						<li key={s._id} className="flex items-center justify-between">
							<div className="flex items-center gap-2 min-w-0">
								<Avatar>
									{s.studentImageUrl ? (
										<AvatarImage src={s.studentImageUrl} />
									) : (
										<AvatarFallback>
											{getInitialsFromName(s.studentName)}
										</AvatarFallback>
									)}
								</Avatar>
								<div className="truncate">
									<div className="text-sm font-medium truncate">
										{s.studentName}
										{currentUserId === s.studentId && (
											<span className="ml-1 text-xs text-muted-foreground">
												(You)
											</span>
										)}
									</div>
									{s.timeslots.length > 0 && (
										<div className="text-xs text-muted-foreground truncate">
											{s.timeslots.map(timeRange).join(", ")}
										</div>
									)}
								</div>
							</div>
							<Badge variant={signupStatusVariant[s.status]}>
								{statusLabel(s.status)}
							</Badge>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

export function AvailabilityForm({
	isEditing,
	event,
	timeslots,
	onTimeslotsChange,
}: {
	isEditing: boolean;
	event: Event;
	timeslots: DraftTimeslot[];
	onTimeslotsChange: (timeslots: DraftTimeslot[]) => void;
}) {
	const removeTimeslot = (index: number) => {
		if (timeslots.length > 1) {
			onTimeslotsChange(timeslots.filter((_, i) => i !== index));
		}
	};

	const updateTimeslot = (
		index: number,
		field: "startTime" | "endTime",
		value: string,
	) => {
		onTimeslotsChange(
			timeslots.map((slot, i) =>
				i === index ? { ...slot, [field]: value } : slot,
			),
		);
	};

	return (
		<div className="pt-4 border-t space-y-4">
			<div>
				<h4 className="text-sm font-medium mb-3">
					{isEditing
						? "Update Your Availability"
						: "Select Your Availability (Optional)"}
				</h4>
				<p className="text-xs text-muted-foreground mb-3">
					If you can only work part of the event, select your available time
					range(s). Add a second timeslot if you have a class break.
				</p>
				<div className="space-y-3">
					{timeslots.map((slot, index) => (
						<div key={slot.id} className="space-y-2">
							<div className="flex items-center gap-2">
								<Label className="text-xs text-muted-foreground">
									Timeslot {index + 1}
								</Label>
								{timeslots.length > 1 && (
									<Button
										variant="ghost"
										size="icon"
										className="h-6 w-6"
										onClick={() => removeTimeslot(index)}
									>
										<Trash2 className="h-3 w-3" />
									</Button>
								)}
							</div>
							<div className="grid grid-cols-2 gap-4">
								<div className="space-y-2">
									<Label htmlFor={`start-time-${index}`} className="text-sm">
										Start Time
									</Label>
									<input
										id={`start-time-${index}`}
										type="time"
										value={slot.startTime}
										onChange={(e) =>
											updateTimeslot(index, "startTime", e.target.value)
										}
										min={event.startTime}
										max={event.endTime}
										className="w-full px-3 py-2 border border-border rounded-md text-sm"
									/>
								</div>
								<div className="space-y-2">
									<Label htmlFor={`end-time-${index}`} className="text-sm">
										End Time
									</Label>
									<input
										id={`end-time-${index}`}
										type="time"
										value={slot.endTime}
										onChange={(e) =>
											updateTimeslot(index, "endTime", e.target.value)
										}
										min={event.startTime}
										max={event.endTime}
										className="w-full px-3 py-2 border border-border rounded-md text-sm"
									/>
								</div>
							</div>
						</div>
					))}
					{timeslots.length < MAX_TIMESLOTS && (
						<Button
							variant="outline"
							size="sm"
							onClick={() => onTimeslotsChange([...timeslots, emptyTimeslot()])}
							className="gap-2 bg-transparent"
						>
							<Plus className="h-4 w-4" />
							Add Second Timeslot
						</Button>
					)}
				</div>
			</div>
		</div>
	);
}

export function YourSignup({
	signup,
	isConfirmingCancel,
	onEdit,
	onCancel,
}: {
	signup: Omit<RosterSignup, "studentImageUrl">;
	isConfirmingCancel: boolean;
	onEdit: () => void;
	onCancel: () => void;
}) {
	return (
		<div className="pt-4 border-t space-y-3">
			<div className="flex items-center gap-2">
				<span className="text-sm font-medium">Your Status:</span>
				<Badge variant={signupStatusVariant[signup.status]}>
					{statusLabel(signup.status)}
				</Badge>
			</div>
			{signup.timeslots.length > 0 && (
				<div className="text-sm space-y-1">
					<span className="font-medium">Your Availability:</span>
					{signup.timeslots.map((slot, index) => (
						<div
							key={`${slot.startTime}-${slot.endTime}`}
							className="text-muted-foreground pl-4"
						>
							Timeslot {index + 1}: {formatTime(slot.startTime)} -{" "}
							{formatTime(slot.endTime)}
						</div>
					))}
				</div>
			)}
			<div className="flex gap-2">
				<Button
					variant="outline"
					size="sm"
					onClick={onEdit}
					className="gap-2 bg-transparent"
				>
					<Edit2 className="h-3.5 w-3.5" />
					Edit Availability
				</Button>
				<Button
					variant={isConfirmingCancel ? "destructive" : "outline"}
					size="sm"
					onClick={onCancel}
					className={isConfirmingCancel ? "gap-2" : "gap-2 bg-transparent"}
				>
					<X className="h-3.5 w-3.5" />
					{isConfirmingCancel ? "Are you sure?" : "Cancel Signup"}
				</Button>
			</div>
		</div>
	);
}
