"use client";

import { useMutation } from "convex/react";
import { Check, Copy, RefreshCcw } from "lucide-react";
import { useRef, useState } from "react";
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
import { useAcknowledgement } from "@/hooks/use-acknowledgement";

const COPY_LABELS = {
	idle: "Copy link",
	copied: "Copied",
	failed: "Link selected",
} as const;

export function CalendarFeedSection({ calendarUrl }: { calendarUrl?: string }) {
	const generateCalendarToken = useMutation(api.calendar.generateCalendarToken);
	const linkText = useRef<HTMLParagraphElement>(null);
	const copyResult = useAcknowledgement<"copied" | "failed">();
	const newLinkResult = useAcknowledgement<"made">();
	const [replacedLink, setReplacedLink] = useState(false);
	const [linkError, setLinkError] = useState<string | null>(null);

	const makeLink = async () => {
		setLinkError(null);

		try {
			await generateCalendarToken();

			if (calendarUrl) {
				setReplacedLink(true);
				newLinkResult.show("made");
			}
		} catch (error) {
			console.error(error);
			setLinkError("Couldn't make a new link. Try again.");
		}
	};

	const selectLink = () => {
		const selection = window.getSelection();

		if (!linkText.current || !selection) return;

		selection.selectAllChildren(linkText.current);
	};

	const copyLink = async () => {
		try {
			await navigator.clipboard.writeText(calendarUrl ?? "");
			copyResult.show("copied");
		} catch {
			selectLink();
			copyResult.show("failed");
		}
	};

	if (calendarUrl === "") {
		return (
			<div className="space-y-3 p-4">
				<p className="text-sm">You don&apos;t have a calendar link yet.</p>
				<Button onClick={() => void makeLink()}>Create calendar link</Button>
				{linkError && (
					<p role="alert" className="text-sm text-danger">
						{linkError}
					</p>
				)}
			</div>
		);
	}

	const subscribeUrl = calendarUrl?.replace(/^https?:/, "webcal:");

	return (
		<>
			<div className="space-y-1 p-4">
				<p className="text-sm font-medium">Your calendar link</p>
				<p
					ref={linkText}
					className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]"
				>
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
				<Button variant="outline" onClick={() => void copyLink()}>
					{copyResult.shown === "copied" ? (
						<Check aria-hidden className="text-ok" />
					) : (
						<Copy aria-hidden />
					)}
					<span aria-live="polite">{COPY_LABELS[copyResult.shown ?? "idle"]}</span>
				</Button>
			</div>

			<details className="px-4">
				<summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary focus-visible:ring-2 focus-visible:ring-primary">
					Calendar privacy and link replacement
				</summary>
				<div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
					<div className="space-y-1">
						{replacedLink && (
							<p className="text-sm font-medium">
								Your old link stopped working. Subscribe again with the link above.
							</p>
						)}
						<p className="text-sm text-muted-foreground">
							Anyone with this link can read your calendar. Keep it private, and make a new one if it
							leaks.
						</p>
						{linkError && (
							<p role="alert" className="text-sm text-danger">
								{linkError}
							</p>
						)}
					</div>
					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button variant="outline" className="shrink-0">
								{newLinkResult.shown ? (
									<Check aria-hidden className="text-ok" />
								) : (
									<RefreshCcw aria-hidden />
								)}
								<span aria-live="polite">{newLinkResult.shown ? "New link made" : "New link"}</span>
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
									onClick={() => void makeLink()}
								>
									Make new link
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
			</details>
		</>
	);
}
