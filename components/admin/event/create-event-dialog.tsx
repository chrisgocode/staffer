"use client";

import { useMutation, useQuery } from "convex/react";
import type React from "react";
import { useReducer } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import {
	blankEventForm,
	eventFormSubmission,
	eventFormTransition,
	eventFormView,
	initialEventFormState,
} from "@/lib/event-form";

interface CreateEventDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function CreateEventDialog({
	open,
	onOpenChange,
}: CreateEventDialogProps) {
	const user = useQuery(api.users.getCurrentUser);
	const addEvent = useMutation(api.events.createEvent);

	const [form, dispatch] = useReducer(
		eventFormTransition,
		blankEventForm(),
		initialEventFormState,
	);

	const view = eventFormView(form);

	const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
		e.preventDefault();

		if (!user || !view.canSubmit) return;

		const submission = eventFormSubmission(form.values);

		if (submission.kind === "invalid") {
			toast.error(submission.message);

			return;
		}

		dispatch({ type: "saveStarted" });

		addEvent(submission.event).then(
			() => {
				toast.success("Event Created", {
					description: "The event has been successfully created",
				});
				dispatch({ type: "saveAccepted" });
				onOpenChange(false);
			},
			(cause: unknown) => {
				toast.error(getConvexErrorMessage(cause, "Failed to create event"));
				dispatch({ type: "saveRejected" });
			},
		);
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (view.canDismiss) onOpenChange(next);
			}}
		>
			<DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>Create New Event</DialogTitle>
					<DialogDescription>
						Add a new event for students to sign up for
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={handleSubmit} className="space-y-4 mt-4">
					<div className="space-y-2">
						<Label htmlFor="title">Event Title</Label>
						<Input
							id="title"
							placeholder="Fall Career Fair"
							value={form.values.title}
							onChange={(e) =>
								dispatch({
									type: "fieldChanged",
									field: "title",
									value: e.target.value,
								})
							}
							required
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="description">Description</Label>
						<Textarea
							id="description"
							placeholder="Describe the event and what students will do..."
							value={form.values.description}
							onChange={(e) =>
								dispatch({
									type: "fieldChanged",
									field: "description",
									value: e.target.value,
								})
							}
							rows={4}
						/>
					</div>
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div className="space-y-2">
							<Label htmlFor="date">Date</Label>
							<Input
								id="date"
								type="date"
								value={form.values.date}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "date",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="location">Location</Label>
							<Input
								id="location"
								placeholder="NC Multipurpose Room"
								value={form.values.location}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "location",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
						<div className="space-y-2">
							<Label htmlFor="startTime">Start Time</Label>
							<Input
								id="startTime"
								type="time"
								value={form.values.startTime}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "startTime",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="endTime">End Time</Label>
							<Input
								id="endTime"
								type="time"
								value={form.values.endTime}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "endTime",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="spotsTotal">Total Spots</Label>
							<Input
								id="spotsTotal"
								type="number"
								min="1"
								placeholder="15"
								value={form.values.spotsTotal}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "spotsTotal",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
					</div>
					<div className="flex gap-3 pt-4">
						<Button type="submit" className="flex-1" disabled={!view.canSubmit}>
							{view.isSaving ? "Creating…" : "Create Event"}
						</Button>
						<Button
							type="button"
							variant="outline"
							disabled={!view.canDismiss}
							onClick={() => onOpenChange(false)}
						>
							Cancel
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
