"use client";

import { OptionalBoundary } from "@/components/error-boundaries";
import { FirstRunChecklist } from "@/components/student/first-run-checklist";
import { cn } from "@/lib/utils";
import { NextUpSkeleton } from "@/components/loading-states";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "convex/react";
import { format } from "date-fns";
import { CalendarPlus, CalendarDays, MapPin, Users, Clock3 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogTitle,
	DialogDescription,
	DialogTrigger,
} from "@/components/ui/dialog";
import { api } from "@/convex/_generated/api";
import { useNewYorkMinute } from "@/hooks/use-today-in-new-york";
import { formatTimeRange, parseLocalDate } from "@/lib/date-utils";
import { workLabel } from "@/lib/next-up";

function CalendarFeed() {
	const feed = useQuery(api.calendar.getMyCalendarUrl, {});
	const [message, setMessage] = useState("");

	if (feed === undefined) {
		return (
			<Skeleton className="flex h-11 grow items-center gap-2 px-3 text-sm font-medium">
				<CalendarPlus className="size-4" />
				Sync calendar
			</Skeleton>
		);
	}

	if (!feed) return null;

	return (
		<Dialog onOpenChange={() => setMessage("")}>
			<DialogTrigger asChild>
				<Button variant="secondary" className="grow">
					<CalendarPlus />
					Sync calendar
				</Button>
			</DialogTrigger>
			<DialogContent className="bg-surface">
				<DialogTitle className="pr-10">Subscribe to calendar</DialogTitle>
				<DialogDescription>
					Subscribe to your shifts and scheduled events. Keep your personal feed URL
					private.
				</DialogDescription>
				<div className="flex flex-wrap gap-2">
					<Button asChild className="grow">
						<a href={feed.url.replace(/^https?:/, "webcal:")}>Subscribe</a>
					</Button>
					<Button
						className="grow"
						variant="outline"
						onClick={() => {
							if (!("clipboard" in navigator)) {
								setMessage("Clipboard unavailable. Open Me to copy the URL.");

								return;
							}

							navigator.clipboard.writeText(feed.url).then(
								() => setMessage("Calendar URL copied"),
								() => setMessage("Copy failed. Check clipboard permissions."),
							);
						}}
					>
						Copy calendar URL
					</Button>
				</div>
				{message && <output className="text-sm">{message}</output>}
			</DialogContent>
		</Dialog>
	);
}

export function NextUp() {
	const now = useNewYorkMinute();
	const today = now.slice(0, 10);

	const result = useQuery(api.upcomingWork.getMyUpcomingWork, {
		days: 60,
		refreshDate: today,
	});

	const next = result?.items.find(
		(item) => item.status === "SCHEDULED" && item.date + "T" + item.endTime > now,
	);

	return (
		<>
			{!result && <NextUpSkeleton />}
			{next && (
				<section
					className={cn(
						"grid items-center gap-5 rounded-xl border bg-surface p-4 shadow-sm sm:p-6 lg:grid-cols-[1fr_auto]",
						next.date === today && "border-primary",
					)}
				>
					<div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
						<div className="flex flex-wrap items-center gap-3">
							<h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
								{next.eventId ? "Next event" : "Next shift"}
							</h2>
							<span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-1 text-xs font-medium text-primary">
								<Clock3 size={14} aria-hidden />
								{workLabel(next, now)}
							</span>
						</div>
						{next.eventId && <p className="font-semibold">{next.title}</p>}
						<p className="text-3xl font-bold tracking-tight">
							{formatTimeRange(next.startTime, next.endTime)}
						</p>
						<p>
							{next.date === today && "Today · "}
							{format(parseLocalDate(next.date), "EEEE, MMMM d")}
						</p>
						<p className="flex items-center gap-2 text-sm text-muted-foreground">
							<MapPin size={16} aria-hidden />
							{next.location}
						</p>
						{next.coworkers.length > 0 && (
							<p className="flex items-start gap-2 text-sm text-muted-foreground">
								<Users size={16} className="shrink-0" aria-hidden />
								With {next.coworkers.join(", ")}
							</p>
						)}
					</div>
					<div className="flex flex-wrap gap-2 lg:flex-col">
						<OptionalBoundary>
							<CalendarFeed />
						</OptionalBoundary>
						<Button asChild variant="secondary" className="grow bg-accent-soft text-primary">
							{next.eventId ? (
								<Link
									href={{ pathname: "/student/events", query: { event: next.eventId } }}
								>
									View event
								</Link>
							) : (
								<Link href={{ pathname: "/student/schedule", query: { date: next.date } }}>View shift</Link>
							)}
						</Button>
					</div>
				</section>
			)}
			<OptionalBoundary>
				<FirstRunChecklist compact={!result || Boolean(next)} />
			</OptionalBoundary>
			{result && !next && (
				<section className="rounded-xl border bg-surface p-6">
					<CalendarDays className="mb-3 text-primary" aria-hidden />
					<h2 className="text-xl font-semibold">Nothing scheduled</h2>
					<p className="mt-1 text-muted-foreground">
						No shifts or confirmed events in the next 60 days. Browse events to request
						a spot.
					</p>
				</section>
			)}
		</>
	);
}
