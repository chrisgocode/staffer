"use client";

import { useMutation } from "convex/react";
import { AlertCircleIcon, RefreshCcw } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "@/components/ui/shadcn-io/copy-button";
import { api } from "@/convex/_generated/api";

export function CalendarFeedSection({ calendarUrl }: { calendarUrl: string }) {
	const generateCalendarToken = useMutation(api.calendar.generateCalendarToken);

	const handleRegenerateToken = async () => {
		try {
			await generateCalendarToken();
			toast.success("Calendar token regenerated successfully!");
		} catch (error) {
			console.error(error);
			toast.error("Failed to regenerate token. Please try again.");
		}
	};

	return (
		<>
			<div className="space-y-2">
				<Label
					htmlFor="calendar-url"
					className="text-sm font-medium text-muted-foreground"
				>
					Calendar URL
				</Label>
				<div className="flex flex-row gap-2">
					<Input
						id="calendar-url"
						value={calendarUrl}
						disabled
						className="bg-muted cursor-not-allowed"
					/>
					<CopyButton
						variant="outline"
						aria-label="Copy calendar URL"
						content={calendarUrl}
						onCopy={() =>
							toast.success("Calendar URL copied to clipboard!")
						}
					/>
					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button variant="outline" size="icon" aria-label="Regenerate calendar URL">
								<RefreshCcw className="h-4 w-4" />
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>
									Regenerate Calendar Token?
								</AlertDialogTitle>
								<AlertDialogDescription>
									This will invalidate your current calendar URL.
									You&apos;ll need to update any calendar subscriptions
									with the new URL. This action cannot be undone.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Cancel</AlertDialogCancel>
								<AlertDialogAction
									className="bg-danger text-surface hover:bg-danger/90"
									onClick={() => void handleRegenerateToken()}
								>
									Regenerate Token
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
			</div>
			<div className="grid w-full max-w-xl items-start gap-4">
				<Alert variant="warning">
					<AlertCircleIcon />
					<AlertTitle>Keep your calendar URL private</AlertTitle>
					<AlertDescription>
						<p>
							This URL contains a private token that grants read-only
							access to your calendar. Only add it to trusted calendar
							applications.
						</p>
						<p>
							If you believe your URL has been compromised, regenerate
							your token immediately and update your calendar
							subscription.
						</p>
					</AlertDescription>
				</Alert>
			</div>
		</>
	);
}
