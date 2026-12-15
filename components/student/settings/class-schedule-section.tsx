"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery } from "convex/react";
import { AlertCircleIcon, FileText, Trash2 } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Dropzone,
	DropzoneContent,
	DropzoneEmptyState,
} from "@/components/ui/shadcn-io/dropzone";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { formatTimeRange } from "@/lib/date-utils";
import { daysOfWeek } from "@/lib/schedule-preferences";
import {
	type ClassSchedule,
	parse12HourTo24Hour,
	parseDaysToIndices,
} from "@/lib/schedule-conflict-utils";

const MAX_SCHEDULE_BYTES = 1024 * 1024;

function ScheduleFileLink() {
	const scheduleUrl = useQuery(api.users.getScheduleUrl, {});

	if (scheduleUrl === undefined) {
		return (
			<Skeleton className="inline-flex h-11 items-center border px-4 text-sm font-medium">
				View
			</Skeleton>
		);
	}

	if (!scheduleUrl) return null;

	return (
		<Button variant="outline" onClick={() => window.open(scheduleUrl, "_blank")}>
			View
		</Button>
	);
}

const NOT_A_PDF = "That file isn't a PDF. Upload the PDF from Student Link.";
const TOO_LARGE = "That file is over 1 MB. Upload a smaller PDF.";

export function ClassScheduleSection({
	schedule,
}: {
	schedule: Doc<"users">["schedule"];
}) {
	const generateUploadUrl = useMutation(api.users.generateUploadUrl);
	const uploadSchedule = useMutation(api.users.uploadSchedule);
	const deleteSchedule = useMutation(api.users.deleteSchedule);
	const [isUploadingSchedule, setIsUploadingSchedule] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);

	const handleScheduleUpload = async (files: File[]) => {
		const file = files.at(0);

		if (!file) return;

		setProblem(null);

		if (file.type !== "application/pdf") {
			setProblem(NOT_A_PDF);

			return;
		}

		if (file.size > MAX_SCHEDULE_BYTES) {
			setProblem(TOO_LARGE);

			return;
		}

		setIsUploadingSchedule(true);

		try {
			const uploadUrl = await generateUploadUrl();

			const result = await fetch(uploadUrl, {
				method: "POST",
				headers: { "Content-Type": file.type },
				body: file,
			});

			if (!result.ok) {
				throw new Error("Upload failed");
			}

			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			const { storageId } = (await result.json()) as {
				storageId: Id<"_storage">;
			};

			await uploadSchedule({ storageId, filename: file.name });
		} catch (error) {
			console.error(error);
			setProblem(getConvexErrorMessage(error, "Couldn't upload your schedule. Try again."));
		} finally {
			setIsUploadingSchedule(false);
		}
	};

	const handleScheduleDelete = async () => {
		setProblem(null);

		try {
			await deleteSchedule();
		} catch (error) {
			console.error(error);
			setProblem("Couldn't delete your schedule. Try again.");
		}
	};

	return (
		<>
			{schedule?.current ? (
				<div className="space-y-2 p-4">
				<div className="flex items-center gap-3">
					<FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
					<span className="min-w-0 flex-1 truncate text-sm font-medium">
						{schedule.current.filename || "schedule.pdf"}
					</span>
					<ScheduleFileLink />
					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button variant="outline" size="icon" aria-label="Delete class schedule">
								<Trash2 className="size-4" />
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>Delete Schedule?</AlertDialogTitle>
								<AlertDialogDescription>
									This will permanently delete your uploaded schedule. This action cannot be
									undone.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Cancel</AlertDialogCancel>
								<AlertDialogAction
									className="bg-danger text-surface hover:bg-danger/90"
									onClick={() => void handleScheduleDelete()}
								>
									Delete
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
				{problem && (
					<p role="alert" className="text-sm text-danger">
						{problem}
					</p>
				)}
				</div>
			) : (
				<div className="space-y-2 p-4">
					<Dropzone
						accept={{ "application/pdf": [".pdf"] }}
						maxFiles={1}
						maxSize={MAX_SCHEDULE_BYTES}
						onDrop={(files) => void handleScheduleUpload(files)}
						disabled={isUploadingSchedule}
						onError={(error) =>
							setProblem(error.message.startsWith("File type") ? NOT_A_PDF : TOO_LARGE)
						}
					>
						<DropzoneEmptyState />
						<DropzoneContent />
					</Dropzone>
					{problem ? (
						<p role="alert" className="text-sm text-danger">
							{problem}
						</p>
					) : (
						<p className="text-xs text-muted-foreground">PDF from Student Link, up to 1 MB.</p>
					)}
				</div>
			)}

			{schedule?.current && <ParsedClasses classes={schedule.current.classes} />}

			{schedule?.upload?.kind === "parsing" && (
				<p className="p-4 text-sm text-muted-foreground">
					Reading {schedule.upload.filename ?? "your schedule"}…
				</p>
			)}
			{schedule?.upload?.kind === "rejected" && (
				<div className="p-4">
					<Alert variant="destructive">
						<AlertCircleIcon />
						<AlertTitle>Schedule not updated</AlertTitle>
						<AlertDescription>{schedule.upload.message}</AlertDescription>
					</Alert>
				</div>
			)}
		</>
	);
}

function ParsedClasses({ classes }: { classes: ClassSchedule[] }) {
	if (classes.length === 0) {
		return <p className="p-4 text-sm font-medium">No classes found in this schedule</p>;
	}

	return (
		<div className="p-4">
			<h3 className="mb-2 text-sm font-medium">Classes</h3>
			<ul aria-label="Classes" className="space-y-2">
				{classes.map((meeting) => (
					<li
						key={`${meeting.days}-${meeting.startTime}-${meeting.dates}`}
						className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm"
					>
						<span>
							<span className="font-medium">
								{parseDaysToIndices(meeting.days)
									.map((day) => daysOfWeek[day].short)
									.join(", ")}
							</span>
							{" · "}
							{formatTimeRange(
								parse12HourTo24Hour(meeting.startTime) ?? meeting.startTime,
								parse12HourTo24Hour(meeting.endTime) ?? meeting.endTime,
							)}
						</span>
						<span className="text-xs text-muted-foreground">{meeting.dates}</span>
					</li>
				))}
			</ul>
		</div>
	);
}
