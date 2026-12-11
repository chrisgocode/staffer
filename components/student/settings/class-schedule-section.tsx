"use client";

import { useMutation, useQuery } from "convex/react";
import { AlertCircleIcon, FileText, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
import { Label } from "@/components/ui/label";
import {
	Dropzone,
	DropzoneContent,
	DropzoneEmptyState,
} from "@/components/ui/shadcn-io/dropzone";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { getConvexErrorMessage } from "@/lib/convex-error";

const MAX_SCHEDULE_BYTES = 1024 * 1024;

export function ClassScheduleSection({
	schedule,
}: {
	schedule: Doc<"users">["schedule"];
}) {
	const generateUploadUrl = useMutation(api.users.generateUploadUrl);
	const uploadSchedule = useMutation(api.users.uploadSchedule);
	const deleteSchedule = useMutation(api.users.deleteSchedule);
	const scheduleUrl = useQuery(api.users.getScheduleUrl, {});
	const [isUploadingSchedule, setIsUploadingSchedule] = useState(false);

	const handleScheduleUpload = async (files: File[]) => {
		const file = files.at(0);

		if (!file) return;

		if (file.type !== "application/pdf") {
			toast.error("Invalid file type. Please upload a PDF file.");

			return;
		}

		if (file.size > MAX_SCHEDULE_BYTES) {
			toast.error("File size exceeds 1MB. Please upload a smaller file.");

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

			toast.success("Schedule uploaded. Reading your classes…");
		} catch (error) {
			console.error(error);
			toast.error(
				getConvexErrorMessage(error, "Failed to upload schedule. Please try again."),
			);
		} finally {
			setIsUploadingSchedule(false);
		}
	};

	const handleScheduleDelete = async () => {
		try {
			await deleteSchedule();
			toast.success("Schedule deleted successfully!");
		} catch (error) {
			console.error(error);
			toast.error("Failed to delete schedule. Please try again.");
		}
	};

	return (
		<div className="space-y-2">
			<Label className="text-sm font-medium text-muted-foreground">
				Class Schedule
			</Label>
			<div className="flex flex-col gap-2">
				{schedule?.current ? (
					<div className="flex items-center gap-2 p-4 border rounded-md">
						<FileText className="h-5 w-5 text-muted-foreground" />
						<span className="flex-1 text-sm">
							{schedule.current.filename || "schedule.pdf"}
						</span>
						{scheduleUrl && (
							<Button
								variant="outline"
								size="sm"
								onClick={() => window.open(scheduleUrl, "_blank")}
							>
								View
							</Button>
						)}
						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button variant="outline" size="icon" aria-label="Delete class schedule">
									<Trash2 className="h-4 w-4" />
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Delete Schedule?</AlertDialogTitle>
									<AlertDialogDescription>
										This will permanently delete your uploaded schedule.
										This action cannot be undone.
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
				) : (
					<Dropzone
						accept={{ "application/pdf": [".pdf"] }}
						maxFiles={1}
						maxSize={MAX_SCHEDULE_BYTES}
						onDrop={(files) => void handleScheduleUpload(files)}
						disabled={isUploadingSchedule}
						onError={(error) => {
							toast.error(error.message);
						}}
					>
						<DropzoneEmptyState />
						<DropzoneContent />
					</Dropzone>
				)}
			</div>
			{schedule?.upload?.kind === "parsing" && (
				<p className="text-sm text-muted-foreground">
					Reading {schedule.upload.filename ?? "your schedule"}…
				</p>
			)}
			{schedule?.upload?.kind === "rejected" && (
				<Alert variant="destructive">
					<AlertCircleIcon />
					<AlertTitle>Schedule not updated</AlertTitle>
					<AlertDescription>{schedule.upload.message}</AlertDescription>
				</Alert>
			)}
			<p className="text-xs text-muted-foreground">
				Upload your class schedule from Student Link (PDF format, max
				1MB)
			</p>
		</div>
	);
}
