"use client";

import { EventFitNote } from "./event-fit-note";

import { useMutation, useQuery } from "convex/react";
import { Calendar, Clock, MapPin, Users } from "lucide-react";
import { useReducer, useState } from "react";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { toast } from "sonner";
import { OptionalBoundary } from "@/components/error-boundaries";
import { undoLabel } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import { eventPhase } from "@/lib/event-phase";
import { api } from "@/convex/_generated/api";
import { formatDate, formatTimeRange } from "@/lib/date-utils";
import {
	eventDialogSubmission,
	eventDialogTransition,
	eventDialogView,
	initialEventDialogState,
	type SubmissionProblem,
} from "@/lib/event-dialog-mode";
import type { Event } from "@/lib/types";
import type { Timeslot } from "@/lib/timeslots";
import { AvailabilityForm, EventRoster, YourSignup } from "./event-signup-sections";

const submissionProblems = {
	eventFull: "This event is full. No spots are left.",
	invalidTimeRange: "Choose times within the event hours.",
	overlappingTimeslots: "Your two timeslots can't overlap.",
} satisfies Record<SubmissionProblem, string>;

interface EventDetailDialogProps {
	event: Event | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

function useEventSignups(event: Event | null) {
	const user = useQuery(api.users.getCurrentUser);
	const hasActiveAccess = user?.accessStatus === "ACTIVE";

	const userSignups = useQuery(api.signups.mySignupSummaries, hasActiveAccess ? {} : "skip");

	const eventSignups = useQuery(
		api.signups.getPublicEventSignups,
		event && hasActiveAccess ? { eventId: event._id } : "skip",
	);

	return {
		user,
		userSignups,
		eventSignups,
	};
}

export function EventDetailDialog({ event, open, onOpenChange }: EventDetailDialogProps) {
	const { user, userSignups, eventSignups } = useEventSignups(event);
	const addSignup = useMutation(api.signups.signupForEvent);
	const updateSignup = useMutation(api.signups.editSignupEvent);
	const deleteSignup = useMutation(api.signups.cancelSignup);

	const [dialog, dispatch] = useReducer(
		eventDialogTransition,
		undefined,
		initialEventDialogState,
	);

	const [problem, setProblem] = useState<string | null>(null);

	const today = useTodayInNewYork();

	if (!event || !userSignups) return null;
	const past = eventPhase(event, today) === "past";

	const existingSignup = userSignups.find((signup) => signup.eventId === event._id);

	const viewer = {
		isStudent: user?.role === "STUDENT",
		hasSignup: existingSignup !== undefined,
		signupStatus: existingSignup?.status,
	};

	const view = eventDialogView(dialog, viewer, event);

	const handleEditSignup = () => {
		if (existingSignup) {
			dispatch({
				type: "editPressed",
				signupTimeslots:
					existingSignup.timeslots.length === 1 &&
					existingSignup.timeslots[0].startTime === event.startTime &&
					existingSignup.timeslots[0].endTime === event.endTime
						? []
						: existingSignup.timeslots,
			});
		}
	};

	const handleSignUp = () => {
		if (!user) return;

		const submission = eventDialogSubmission(dialog, viewer, event);

		if (!submission) return;

		if (submission.kind === "blocked") {
			setProblem(submissionProblems[submission.problem]);

			return;
		}

		setProblem(null);
		dispatch({ type: "saveStarted" });

		const request =
			submission.kind === "update" && existingSignup
				? updateSignup({
						signupId: existingSignup._id,
						timeslots: submission.timeslots,
					})
				: addSignup({ eventId: event._id, timeslots: submission.timeslots }).then(
						(signupId) => {
							return toast.success("Pending approval", {
								description: event.title,
								duration: 8000,
								action: {
									label: undoLabel,
									onClick: () => {
										deleteSignup({ signupId }).catch((cause: unknown) =>
											toast.error(getConvexErrorMessage(cause, "Couldn't undo your signup")),
										);
									},
								},
							});
						},
					);

		request.then(
			() => {
				dispatch({ type: "submitted" });
				onOpenChange(false);
			},
			(cause: unknown) => {
				dispatch({ type: "saveRejected" });
				setProblem(getConvexErrorMessage(cause, "Couldn't save your signup. Try again."));
			},
		);
	};

	const handleCancelSignup = () => {
		if (!view.confirmingCancel) {
			dispatch({ type: "cancelSignupPressed" });

			return;
		}

		if (!existingSignup) return;

		setProblem(null);
		deleteSignup({ signupId: existingSignup._id }).then(
			() => {
				toast.success("Signup cancelled", { description: event.title });
				dispatch({ type: "cancelConfirmed" });
				onOpenChange(false);
			},
			(cause: unknown) => {
				setProblem(getConvexErrorMessage(cause, "Couldn't cancel your signup. Try again."));
				dispatch({ type: "cancelFailed" });
			},
		);
	};

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={(next) => {
				if (!next) setProblem(null);
				onOpenChange(next);
			}}
			title={event.title}
			footer={
				past ? (
					<Button className="w-full" onClick={() => onOpenChange(false)}>Browse events</Button>
				) : view.showsAvailabilityForm && (
					<SignupFooter
						problem={problem}
						showsBack={view.showsBack}
						saving={dialog.saving}
						submitEnabled={view.submitEnabled}
						submitLabel={view.submitLabel}
						onBack={() => dispatch({ type: "backPressed" })}
						onSubmit={handleSignUp}
					/>
				)
			}
		>
			<div className="space-y-3">
				<div className="flex items-center gap-2 text-sm">
					<Calendar className="h-4 w-4 text-muted-foreground" />
					<span>{formatDate(event.date)}</span>
				</div>
				<div className="flex items-center gap-2 text-sm">
					<Clock className="h-4 w-4 text-muted-foreground" />
					<span>{formatTimeRange(event.startTime, event.endTime)}</span>
				</div>
				<div className="flex items-center gap-2 text-sm">
					<MapPin className="h-4 w-4 text-muted-foreground" />
					<span>{event.location}</span>
				</div>
				{past ? <p className="rounded-lg bg-muted p-3 text-sm font-medium">This event has ended.</p> : (
					<div className="flex items-center gap-2 text-sm">
						<Users className="h-4 w-4 text-muted-foreground" />
						<span>
							{event.spotsAvailable} of {event.spotsTotal} spots available
						</span>
					</div>
				)}

				<SignupFit event={event} student={viewer.isStudent} past={past}
					form={view.showsAvailabilityForm} dialog={dialog} signup={existingSignup} />

				{!past && view.showsAvailabilityForm && (
					<AvailabilityForm
						specific={dialog.specific}
						view={view}
						event={event}
						timeslots={dialog.timeslots}
						dispatch={dispatch}
					/>
				)}

				{existingSignup && view.showsSignupSummary && (
					<YourSignup
						disabled={past}
						signup={existingSignup}
						view={view}
						onEdit={handleEditSignup}
						onCancel={handleCancelSignup}
					/>
				)}

				{!view.showsAvailabilityForm && <ProblemNote problem={problem} />}

				{event.description && (
					<p className="whitespace-pre-wrap text-sm text-muted-foreground">
						{event.description}
					</p>
				)}
				<EventRoster signups={eventSignups} currentUserId={user?._id} />
			</div>
		</ResponsiveSheet>
	);
}

function ProblemNote({ problem }: { problem: string | null }) {
	if (!problem) return null;

	return (
		<p role="alert" className="text-sm text-danger">
			{problem}
		</p>
	);
}

function SignupFooter({
	problem,
	showsBack,
	saving,
	submitEnabled,
	submitLabel,
	onBack,
	onSubmit,
}: {
	problem: string | null;
	showsBack: boolean;
	saving: boolean;
	submitEnabled: boolean;
	submitLabel: string;
	onBack: () => void;
	onSubmit: () => void;
}) {
	return (
		<div className="space-y-3">
			<ProblemNote problem={problem} />
			<div className="flex flex-wrap gap-2">
				{showsBack && (
					<Button variant="outline" disabled={saving} onClick={onBack}>
						Cancel
					</Button>
				)}
				<Button
					onClick={onSubmit}
					className="grow whitespace-normal"
					disabled={!submitEnabled}
				>
					{submitLabel}
				</Button>
			</div>
		</div>
	);
}

function SignupFit({ event, student, past, form, dialog, signup }: {
	event: Event;
	student: boolean;
	past: boolean;
	form: boolean;
	dialog: ReturnType<typeof initialEventDialogState>;
	signup?: { timeslots: Timeslot[] };
}) {
	if (!student || past) return null;
	const draft = dialog.specific ? dialog.timeslots : [];

	return (
		<OptionalBoundary fallback={<output className="text-sm text-muted-foreground">Schedule checks are unavailable.</output>}>
			<EventFitNote event={event} slots={form ? draft : signup?.timeslots ?? []} />
		</OptionalBoundary>
	);
}
