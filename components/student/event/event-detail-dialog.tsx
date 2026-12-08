"use client";

import { useMutation, useQuery } from "convex/react";
import {
	Calendar,
	Clock,
	Edit2,
	MapPin,
	Plus,
	Trash2,
	Users,
	X,
} from "lucide-react";
import { useState } from "react";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { api } from "@/convex/_generated/api";
import { formatDate, formatTime } from "@/lib/date-utils";
import { eventDialogMode, type SignupAction } from "@/lib/event-dialog-mode";
import { getInitialsFromName } from "@/lib/name-util";
import { timeslotsOverlap } from "@/lib/timeslots";
import type { Event } from "@/lib/types";

type DraftTimeslot = { id: string; startTime: string; endTime: string };

function emptyTimeslot(): DraftTimeslot {
	return { id: crypto.randomUUID(), startTime: "", endTime: "" };
}

const signupStatusVariant = {
	SCHEDULED: "default",
	PENDING: "destructive",
} as const;

interface EventDetailDialogProps {
	event: Event | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function EventDetailDialog({
	event,
	open,
	onOpenChange,
}: EventDetailDialogProps) {
	const user = useQuery(api.users.getCurrentUser);
	const hasActiveAccess = user?.accessStatus === "ACTIVE";
	const addSignup = useMutation(api.signups.signupForEvent);

	const userSignups =
		useQuery(api.signups.getUserSignups, hasActiveAccess ? {} : "skip") ?? [];

	const updateSignup = useMutation(api.signups.editSignupEvent);
	const deleteSignup = useMutation(api.signups.cancelSignup);

	const eventSignups =
		useQuery(
			api.signups.getPublicEventSignups,
			event && hasActiveAccess ? { eventId: event._id } : "skip",
		) ?? [];

	const [timeslots, setTimeslots] = useState<DraftTimeslot[]>(() => [
		emptyTimeslot(),
	]);

	const [signupAction, setSignupAction] = useState<SignupAction | null>(null);

	if (!event) return null;

	const existingSignup = userSignups.find(
		(signup) => signup.eventId === event._id,
	);

	const mode = eventDialogMode({
		isStudent: user?.role === "STUDENT",
		hasSignup: existingSignup !== undefined,
		signupAction,
	});

	const handleEditSignup = () => {
		if (existingSignup) {
			setTimeslots(
				existingSignup.timeslots.length > 0
					? existingSignup.timeslots.map((slot) => ({
							id: crypto.randomUUID(),
							startTime: slot.startTime,
							endTime: slot.endTime,
						}))
					: [emptyTimeslot()],
			);
			setSignupAction("edit");
		}
	};

	const addTimeslot = () => {
		if (timeslots.length < 2) {
			setTimeslots([...timeslots, emptyTimeslot()]);
		}
	};

	const removeTimeslot = (index: number) => {
		if (timeslots.length > 1) {
			setTimeslots(timeslots.filter((_, i) => i !== index));
		}
	};

	const updateTimeslot = (
		index: number,
		field: "startTime" | "endTime",
		value: string,
	) => {
		setTimeslots(
			timeslots.map((slot, i) =>
				i === index ? { ...slot, [field]: value } : slot,
			),
		);
	};

	let signUpLabel = "Sign Up for Event";

	if (mode === "edit") signUpLabel = "Update Signup";
	else if (event.spotsAvailable <= 0) signUpLabel = "Event Full";

	const handleSignUp = () => {
		if (!user) return;

		if (mode !== "signUp" && mode !== "edit") return;

		if (mode === "signUp" && event.spotsAvailable <= 0) {
			toast.error("Event Full", {
				description: "No spots available for this event",
			});

			return;
		}

		const validTimeslots = timeslots.filter(
			(slot) => slot.startTime && slot.endTime,
		);

		for (const slot of validTimeslots) {
			if (
				slot.startTime < event.startTime ||
				slot.endTime > event.endTime ||
				slot.startTime >= slot.endTime
			) {
				toast.error("Invalid Time Range", {
					description: "Please select valid time ranges within the event hours",
				});

				return;
			}
		}

		if (timeslotsOverlap(validTimeslots)) {
			toast.error("Overlapping Timeslots", {
				description: "Your two timeslots can't overlap",
			});

			return;
		}

		// An empty form means the student can work the whole event.
		const chosenTimeslots =
			validTimeslots.length > 0
				? validTimeslots.map(({ startTime, endTime }) => ({
						startTime,
						endTime,
					}))
				: [{ startTime: event.startTime, endTime: event.endTime }];

		if (mode === "edit" && existingSignup) {
			updateSignup({
				signupId: existingSignup._id,
				timeslots: chosenTimeslots,
			}).then(
				() =>
					toast.success("Signup Updated", {
						description: "Your availability has been updated",
					}),
				(cause: unknown) =>
					toast.error(getConvexErrorMessage(cause, "Failed to update signup")),
			);
		} else {
			addSignup({ eventId: event._id, timeslots: chosenTimeslots }).then(
				() =>
					toast.success("You are signed up for this event", {
						description: "Your signup is pending admin approval",
					}),
				(cause: unknown) =>
					toast.error(getConvexErrorMessage(cause, "Failed to sign up")),
			);
		}

		setSignupAction(null);
		setTimeslots([emptyTimeslot()]);
		onOpenChange(false);
	};

	const handleCancelSignup = () => {
		if (mode !== "confirmCancel") {
			setSignupAction("confirmCancel");

			return;
		}

		if (!existingSignup) return;
		deleteSignup({ signupId: existingSignup._id }).then(
			() => {
				toast.success("Signup Cancelled", {
					description: "You have been removed from this event",
				});
				setSignupAction(null);
				onOpenChange(false);
			},
			() => {
				toast.error("Failed to cancel signup", {
					description: "Please try again",
				});
				setSignupAction(null);
			},
		);
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) {
					setSignupAction(null);
					setTimeslots([emptyTimeslot()]);
				}

				onOpenChange(newOpen);
			}}
		>
			<DialogContent className="max-w-2xl">
				<DialogHeader>
					<DialogTitle className="text-2xl">{event.title}</DialogTitle>
					<DialogDescription>{event.description}</DialogDescription>
				</DialogHeader>
				<div className="space-y-4 mt-4">
					<div className="flex items-center gap-2 text-sm">
						<Calendar className="h-4 w-4 text-muted-foreground" />
						<span>{formatDate(event.date)}</span>
					</div>
					<div className="flex items-center gap-2 text-sm">
						<Clock className="h-4 w-4 text-muted-foreground" />
						<span>
							{formatTime(event.startTime)} - {formatTime(event.endTime)}
						</span>
					</div>
					<div className="flex items-center gap-2 text-sm">
						<MapPin className="h-4 w-4 text-muted-foreground" />
						<span>{event.location}</span>
					</div>
					<div className="flex items-center gap-2 text-sm">
						<Users className="h-4 w-4 text-muted-foreground" />
						<span>
							{event.spotsAvailable} of {event.spotsTotal} spots available
						</span>
					</div>

					<div className="pt-4 border-t space-y-3">
						<div className="flex items-center justify-between">
							<h4 className="text-sm font-medium">
								Students Signed Up ({eventSignups.length})
							</h4>
						</div>
						{eventSignups.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								No students have signed up yet.
							</p>
						) : (
							<ul className="space-y-2">
								{eventSignups.map((s) => (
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
													{user?._id === s.studentId && (
														<span className="ml-1 text-xs text-muted-foreground">
															(You)
														</span>
													)}
												</div>
												{s.timeslots.length > 0 && (
													<div className="text-xs text-muted-foreground truncate">
														{s.timeslots
															.map(
																(t) =>
																	`${formatTime(t.startTime)} - ${formatTime(t.endTime)}`,
															)
															.join(", ")}
													</div>
												)}
											</div>
										</div>
										<Badge
											variant={signupStatusVariant[s.status]}
										>
											{s.status.charAt(0).toUpperCase() + s.status.slice(1)}
										</Badge>
									</li>
								))}
							</ul>
						)}
					</div>

					{(mode === "signUp" || mode === "edit") && (
						<div className="pt-4 border-t space-y-4">
							<div>
								<h4 className="text-sm font-medium mb-3">
									{mode === "edit"
										? "Update Your Availability"
										: "Select Your Availability (Optional)"}
								</h4>
								<p className="text-xs text-muted-foreground mb-3">
									If you can only work part of the event, select your available
									time range(s). Add a second timeslot if you have a class
									break.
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
													<Label
														htmlFor={`start-time-${index}`}
														className="text-sm"
													>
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
													<Label
														htmlFor={`end-time-${index}`}
														className="text-sm"
													>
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
									{timeslots.length < 2 && (
										<Button
											variant="outline"
											size="sm"
											onClick={addTimeslot}
											className="gap-2 bg-transparent"
										>
											<Plus className="h-4 w-4" />
											Add Second Timeslot
										</Button>
									)}
								</div>
							</div>
						</div>
					)}

					{existingSignup &&
						(mode === "viewSignup" || mode === "confirmCancel") && (
						<div className="pt-4 border-t space-y-3">
							<div className="flex items-center gap-2">
								<span className="text-sm font-medium">Your Status:</span>
								<Badge
									variant={signupStatusVariant[existingSignup.status]}
								>
									{existingSignup.status.charAt(0).toUpperCase() +
										existingSignup.status.slice(1)}
								</Badge>
							</div>
							{existingSignup.timeslots.length > 0 && (
								<div className="text-sm space-y-1">
									<span className="font-medium">Your Availability:</span>
									{existingSignup.timeslots.map((slot, index) => (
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
									onClick={handleEditSignup}
									className="gap-2 bg-transparent"
								>
									<Edit2 className="h-3.5 w-3.5" />
									Edit Availability
								</Button>
								<Button
									variant={mode === "confirmCancel" ? "destructive" : "outline"}
									size="sm"
									onClick={handleCancelSignup}
									className={
										mode === "confirmCancel" ? "gap-2" : "gap-2 bg-transparent"
									}
								>
									<X className="h-3.5 w-3.5" />
									{mode === "confirmCancel" ? "Are you sure?" : "Cancel Signup"}
								</Button>
							</div>
						</div>
					)}

					{(mode === "signUp" || mode === "edit") && (
						<div className="flex gap-2">
							{mode === "edit" && (
								<Button
									variant="outline"
									onClick={() => {
										setSignupAction(null);
										setTimeslots([emptyTimeslot()]);
									}}
									className="flex-1"
								>
									Cancel
								</Button>
							)}
							<Button
								onClick={handleSignUp}
								className="flex-1"
								disabled={mode === "signUp" && event.spotsAvailable <= 0}
							>
								{signUpLabel}
							</Button>
						</div>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
