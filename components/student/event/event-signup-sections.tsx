"use client";

import { Edit2, Plus, TriangleAlert, Trash2, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StatusChip } from "@/components/status-chip";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { eventTimeOptions } from "@/lib/event-dialog-mode";
import { formatTime, formatTimeRange } from "@/lib/date-utils";
import type { SignupStatus } from "@/lib/signup-status";
import type {
	DraftTimeslot,
	EventDialogAction,
	EventDialogView,
} from "@/lib/event-dialog-mode";
import { getInitialsFromName } from "@/lib/name-util";
import type { Event } from "@/lib/types";

function timeRange(slot: { startTime: string; endTime: string }) {
	return formatTimeRange(slot.startTime, slot.endTime);
}

type RosterSignup = {
	_id: string;
	studentId: string;
	studentName: string;
	studentImageUrl?: string;
	status: SignupStatus;
	timeslots: Array<{ startTime: string; endTime: string }>;
};

export function EventRoster({
	signups,
	currentUserId,
}: {
	signups: RosterSignup[] | undefined;
	currentUserId: string | undefined;
}) {
	if (signups === undefined) {
		return (
			<LoadingRegion>
				<details>
					<summary className="min-h-11 py-3 text-sm font-medium">
						Roster <Skeleton className="inline-block h-5 w-6 align-middle" />
					</summary>
				</details>
			</LoadingRegion>
		);
	}

	return (
		<details>
			<summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
				Roster ({signups.length})
			</summary>
			<RosterList signups={signups} currentUserId={currentUserId} />
		</details>
	);
}

function RosterList({
	signups,
	currentUserId,
}: {
	signups: RosterSignup[];
	currentUserId: string | undefined;
}) {
	return (
		<div className="pt-4 border-t space-y-3">
			<div className="flex items-center justify-between">
				<h4 className="text-sm font-medium">Students Signed Up ({signups.length})</h4>
			</div>
			{signups.length === 0 ? (
				<p className="text-sm text-muted-foreground">No students have signed up yet.</p>
			) : (
				<ul className="space-y-2">
					{signups.map((s) => (
						<li key={s._id} className="flex items-center justify-between">
							<div className="flex items-center gap-2 min-w-0">
								<Avatar>
									{s.studentImageUrl ? (
										<AvatarImage src={s.studentImageUrl} />
									) : (
										<AvatarFallback>{getInitialsFromName(s.studentName)}</AvatarFallback>
									)}
								</Avatar>
								<div className="truncate">
									<div className="text-sm font-medium truncate">
										{s.studentName}
										{currentUserId === s.studentId && (
											<span className="ml-1 text-xs text-muted-foreground">(You)</span>
										)}
									</div>
									{s.timeslots.length > 0 && (
										<div className="text-xs text-muted-foreground truncate">
											{s.timeslots.map(timeRange).join(", ")}
										</div>
									)}
								</div>
							</div>
							<StatusChip status={s.status} />
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

export function AvailabilityForm({
	specific,
	view,
	event,
	timeslots,
	dispatch,
}: {
	specific: boolean;
	view: EventDialogView;
	event: Event;
	timeslots: DraftTimeslot[];
	dispatch: (action: EventDialogAction) => void;
}) {
	const options = eventTimeOptions(event);

	return (
		<div className="pt-4 border-t space-y-4">
			{view.reapprovalWarning && (
				<Alert variant="warning">
					<TriangleAlert />
					<AlertDescription>{view.reapprovalWarning}</AlertDescription>
				</Alert>
			)}
			<div>
				<div className="flex gap-1 rounded-md bg-muted p-1">
					{[false, true].map((choice) => (
						<Button
							key={String(choice)}
							variant={choice === specific ? "default" : "ghost"}
							className="flex-1 px-2"
							aria-pressed={choice === specific}
							disabled={choice && options.length < 2}
							onClick={() => dispatch({ type: "chooseAvailability", specific: choice })}
						>
							{choice ? "Specific times" : "Whole event"}
						</Button>
					))}
				</div>
				{specific && (
					<div className="space-y-3">
						{timeslots.map((slot, index) => (
							<div key={slot.id} className="space-y-2">
								<div className="flex items-center gap-2">
									<Label className="text-xs text-muted-foreground">
										Timeslot {index + 1}
									</Label>
									{view.canRemoveTimeslot && (
										<Button
											variant="ghost"
											size="icon"
											aria-label={`Remove timeslot ${index + 1}`}
											onClick={() => dispatch({ type: "timeslotRemoved", index })}
										>
											<Trash2 className="h-3 w-3" />
										</Button>
									)}
								</div>
								<div className="grid grid-cols-2 gap-3">
									{(["startTime", "endTime"] as const).map((field) => (
										<label key={field} className="text-sm">
											{field === "startTime" ? "Start Time" : "End Time"}
											<select
												className="mt-1 h-11 w-full rounded-md border bg-surface px-2 text-base"
												value={slot[field]}
												onChange={(e) =>
													dispatch({
														type: "timeslotChanged",
														index,
														field,
														value: e.target.value,
													})
												}
											>
												<option value="">Choose</option>
												{slot[field] && !options.includes(slot[field]) && (
													<option value={slot[field]}>{formatTime(slot[field])}</option>
												)}
												{options
													.filter((time) =>
														field === "startTime"
															? time < event.endTime
															: time > event.startTime,
													)
													.map((time) => (
														<option key={time} value={time}>
															{formatTime(time)}
														</option>
													))}
											</select>
										</label>
									))}
								</div>
							</div>
						))}
						{view.canAddTimeslot && (
							<Button
								variant="outline"
								size="sm"
								onClick={() => dispatch({ type: "timeslotAdded" })}
								className="gap-2 bg-transparent"
							>
								<Plus className="h-4 w-4" />
								Add Second Timeslot
							</Button>
						)}
					</div>
				)}
			</div>
		</div>
	);
}

export function YourSignup({
	signup,
	view,
	onEdit,
	onCancel,
	disabled,
}: {
	signup: Pick<RosterSignup, "status" | "timeslots">;
	view: EventDialogView;
	onEdit: () => void;
	onCancel: () => void;
	disabled: boolean;
}) {
	return (
		<div className="pt-4 border-t space-y-3">
			<div className="flex items-center gap-2">
				<span className="text-sm font-medium">Your Status:</span>
				<StatusChip status={signup.status} />
			</div>
			{signup.timeslots.length > 0 && (
				<div className="text-sm space-y-1">
					<span className="font-medium">Your Availability:</span>
					{signup.timeslots.map((slot, index) => (
						<div
							key={`${slot.startTime}-${slot.endTime}`}
							className="text-muted-foreground pl-4"
						>
							Timeslot {index + 1}: {formatTimeRange(slot.startTime, slot.endTime)}
						</div>
					))}
				</div>
			)}
			<div className="flex flex-wrap gap-2">
				<Button
					variant="outline"
					size="sm"
					disabled={disabled}
					onClick={onEdit}
					className="gap-2 bg-transparent"
				>
					<Edit2 className="h-3.5 w-3.5" />
					Edit Availability
				</Button>
				<Button
					variant={view.confirmingCancel ? "destructive" : "outline"}
					size="sm"
					disabled={disabled}
					onClick={onCancel}
					className={view.confirmingCancel ? "gap-2" : "gap-2 bg-transparent"}
				>
					<X className="h-3.5 w-3.5" />
					{view.cancelSignupLabel}
				</Button>
			</div>
		</div>
	);
}
