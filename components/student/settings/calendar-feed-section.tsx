"use client";

import { useMutation } from "convex/react";
import { Copy, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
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
import { api } from "@/convex/_generated/api";

export function CalendarFeedSection({ calendarUrl }: { calendarUrl?: string }) {
	const generateCalendarToken = useMutation(api.calendar.generateCalendarToken);

	const handleRegenerateToken = async () => {
		try {
			await generateCalendarToken();
			toast.success("New calendar link created. Subscribe again with it.");
		} catch (error) {
			console.error(error);
			toast.error("Failed to create a new link. Please try again.");
		}
	};

	const copyLink = () => {
		if (!("clipboard" in navigator)) {
			toast.error("Clipboard unavailable. Select the link and copy it.");

			return;
		}

		navigator.clipboard.writeText(calendarUrl ?? "").then(
			() => toast.success("Calendar URL copied"),
			() => toast.error("Copy failed. Check clipboard permissions."),
		);
	};

	if (calendarUrl === "") {
		return (
			<div className="space-y-3 p-4">
				<p className="text-sm">You don&apos;t have a calendar link yet.</p>
				<Button onClick={() => void handleRegenerateToken()}>Create calendar link</Button>
			</div>
		);
	}

	const subscribeUrl = calendarUrl?.replace(/^https?:/, "webcal:");

	return (
		<>
			<div className="space-y-1 p-4">
				<p className="text-sm font-medium">Your calendar link</p>
				<p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">
					{calendarUrl ?? <span className="pending-text block h-12 sm:h-8" />}
				</p>
			</div>

			<div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-3">
				<Button asChild>
					<a href={subscribeUrl}>Subscribe</a>
				</Button>
				<Button asChild variant="outline">
					<a
						href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(subscribeUrl ?? "")}`}
						target="_blank"
						rel="noreferrer"
					>
						Add to Google Calendar
					</a>
				</Button>
				<Button variant="outline" onClick={copyLink}>
					<Copy aria-hidden />
					Copy link
				</Button>
			</div>

			<div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
				<p className="text-sm text-muted-foreground">
					Anyone with this link can read your calendar. Keep it private, and make a new one if it
					leaks.
				</p>
				<AlertDialog>
					<AlertDialogTrigger asChild>
						<Button variant="outline" className="shrink-0">
							<RefreshCcw aria-hidden />
							New link
						</Button>
					</AlertDialogTrigger>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Make a new calendar link?</AlertDialogTitle>
							<AlertDialogDescription>
								Your current link stops working. Calendars subscribed to it stop updating until you
								subscribe again with the new link.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>Cancel</AlertDialogCancel>
							<AlertDialogAction
								className="bg-danger text-surface hover:bg-danger/90"
								onClick={() => void handleRegenerateToken()}
							>
								Make new link
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</div>
		</>
	);
}
