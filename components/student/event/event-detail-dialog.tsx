"use client";

import { useMutation, useQuery } from "convex/react";
import { Calendar, Clock, MapPin, Users } from "lucide-react";
import { useState } from "react";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/convex/_generated/api";
import { formatDate, formatTime } from "@/lib/date-utils";
import { eventDialogMode, type SignupAction } from "@/lib/event-dialog-mode";
import { timeslotsOverlap } from "@/lib/timeslots";
import type { Event } from "@/lib/types";
import {
	AvailabilityForm,
	type DraftTimeslot,
	EventRoster,
	emptyTimeslot,
	submitLabel,
	YourSignup,
} from "./event-signup-sections";

interface EventDetailDialogProps {
	event: Event | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

function useEventSignups(event: Event | null) {
	const user = useQuery(api.users.getCurrentUser);
	const hasActiveAccess = user?.accessStatus === "ACTIVE";

	const userSignups = useQuery(
		api.signups.getUserSignups,
		hasActiveAccess ? {} : "skip",
	);

	const eventSignups = useQuery(
		api.signups.getPublicEventSignups,
		event && hasActiveAccess ? { eventId: event._id } : "skip",
	);

	return {
		user,
		userSignups: userSignups ?? [],
		eventSignups: eventSignups ?? [],
	};
}

export function EventDetailDialog({
	event,
	open,
	onOpenChange,
}: EventDetailDialogProps) {
	const { user, userSignups, eventSignups } = useEventSignups(event);
	const addSignup = useMutation(api.signups.signupForEvent);
	const updateSignup = useMutation(api.signups.editSignupEvent);
	const deleteSignup = useMutation(api.signups.cancelSignup);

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

	const isFillingInForm = mode === "signUp" || mode === "edit";
	const isFull = event.spotsAvailable <= 0;

	const handleSignUp = () => {
		if (!user) return;

		if (!isFillingInForm) return;

		if (mode === "signUp" && isFull) {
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

		const leftEmptyToWorkTheWholeEvent = validTimeslots.length === 0;

		const chosenTimeslots =
			!leftEmptyToWorkTheWholeEvent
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

					<EventRoster signups={eventSignups} currentUserId={user?._id} />

					{isFillingInForm && (
						<AvailabilityForm
							isEditing={mode === "edit"}
							event={event}
							timeslots={timeslots}
							onTimeslotsChange={setTimeslots}
						/>
					)}

					{existingSignup &&
						(mode === "viewSignup" || mode === "confirmCancel") && (
							<YourSignup
								signup={existingSignup}
								isConfirmingCancel={mode === "confirmCancel"}
								onEdit={handleEditSignup}
								onCancel={handleCancelSignup}
							/>
						)}

					{isFillingInForm && (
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
								disabled={mode === "signUp" && isFull}
							>
								{submitLabel(mode === "edit", isFull)}
							</Button>
						</div>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
