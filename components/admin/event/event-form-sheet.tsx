"use client";

import { useMutation } from "convex/react";
import type React from "react";
import { useReducer, useId, useState } from "react";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import type { Event } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import {
	blankEventForm,
	eventFormValuesOf,
	eventFormSubmission,
	eventFormTransition,
	eventFormView,
	initialEventFormState,
} from "@/lib/event-form";

export function EventFormSheet({
	event,
	onClose,
}: {
	event?: Event;
	onClose: () => void;
}) {
	const create = useMutation(api.events.createEvent);
	const update = useMutation(api.events.updateEvent);
	const id = useId();

	const [form, dispatch] = useReducer(
		eventFormTransition,
		event ? eventFormValuesOf(event) : blankEventForm(),
		initialEventFormState,
	);

	const view = eventFormView(form);
	const [problem, setProblem] = useState<string | null>(null);

	const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
		e.preventDefault();

		if (!view.canSubmit) return;

		setProblem(null);

		const submission = eventFormSubmission(form.values);

		if (submission.kind === "invalid") {
			setProblem(submission.message);

			return;
		}

		dispatch({ type: "saveStarted" });

		const request = event
			? update({ eventId: event._id, ...submission.event })
			: create(submission.event);

		request.then(
			() => {
				if (!event) toast.success("Event created", { description: submission.event.title });
				dispatch({ type: "saveAccepted" });
				onClose();
			},
			(cause: unknown) => {
				setProblem(getConvexErrorMessage(cause, "Couldn't save the event. Try again."));
				dispatch({ type: "saveRejected" });
			},
		);
	};

	const label = event ? "Save Changes" : "Create Event";

	return (
		<ResponsiveSheet
			fullHeight
			open
			title={event ? "Edit Event" : "Create New Event"}
			onOpenChange={(next) => {
				if (!next && view.canDismiss) onClose();
			}}
			footer={
				<div className="space-y-3">
				{problem && (
					<p role="alert" className="text-sm text-danger">
						{problem}
					</p>
				)}
				<div className="flex gap-3">
					<Button type="submit" form={id} className="flex-1" disabled={!view.canSubmit}>
						{view.isSaving ? "Saving…" : label}
					</Button>
					<Button
						type="button"
						variant="outline"
						disabled={!view.canDismiss}
						onClick={onClose}
					>
						Cancel
					</Button>
				</div>
				</div>
			}
		>
			<form id={id} onSubmit={handleSubmit}>
				<fieldset disabled={view.isSaving} className="min-w-0 space-y-4">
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
					<div className="grid grid-cols-2 md:grid-cols-3 gap-4">
						<div className="space-y-2">
							<Label htmlFor="startTime">Start Time</Label>
							<Input
								id="startTime"
								min="00:00"
								step={view.startStep}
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
								min="00:00"
								step={view.endStep}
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
				</fieldset>
			</form>
		</ResponsiveSheet>
	);
}
