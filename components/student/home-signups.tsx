"use client";

import { SignupsSkeleton } from "@/components/loading-states";
import { useQuery } from "convex/react";
import { format } from "date-fns";
import { CheckCircle2, ChevronRight, CircleDashed } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import { formatTimeRange, parseLocalDate } from "@/lib/date-utils";
import {
	capacity,
	filters,
	needsStaff,
	tracker,
	type HomeFilter,
} from "@/lib/home-signups";
import { sortTimeslots } from "@/lib/timeslots";
import type { Event, SignupSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

function Progress({ status }: { status: SignupSummary["status"] }) {
	const { scheduled, label } = tracker(status);
	const Icon = scheduled ? CheckCircle2 : CircleDashed;

	return (
		<div className="mt-2 space-y-1">
			<div className="flex flex-wrap items-center gap-1 text-xs font-medium text-ok">
				<CheckCircle2 size={14} aria-hidden />
				Requested
				<span
					aria-hidden
					className={cn(
						"mx-1 w-5 border-t",
						!scheduled && "border-dashed border-muted-foreground",
					)}
				/>
				<span
					className={cn(
						"inline-flex items-center gap-1",
						!scheduled && "text-muted-foreground",
					)}
				>
					<Icon size={14} aria-hidden />
					Scheduled
				</span>
			</div>
			<p className={cn("text-xs", scheduled ? "text-ok" : "text-warn")}>{label}</p>
		</div>
	);
}

function OpenSpots({ event }: { event: Event }) {
	const { label, filled } = capacity(event);

	return (
		<div className="mt-3 flex flex-wrap items-center gap-3">
			<div
				className="h-1.5 min-w-12 grow overflow-hidden rounded-full bg-accent-soft"
				aria-hidden
			>
				<div
					className="h-full rounded-full bg-primary"
					style={{ width: filled + "%" }}
				/>
			</div>
			<span className="text-xs font-medium">{label}</span>
		</div>
	);
}

function EventRow({ event, signup }: { event: Event; signup?: SignupSummary }) {
	const date = parseLocalDate(event.date);

	const slots =
		signup && signup.timeslots.length > 0 ? sortTimeslots(signup.timeslots) : [event];

	return (
		<li>
			<Link
				href={{ pathname: "/student/events", query: { event: event._id } }}
				className="flex items-start gap-3 rounded-xl p-3 hover:bg-muted sm:p-4"
			>
				<time
					dateTime={event.date}
					className="flex w-11 shrink-0 flex-col rounded-md bg-muted py-1 text-center text-xs uppercase text-muted-foreground"
				>
					{format(date, "MMM")}
					<strong className="text-lg text-foreground">{format(date, "d")}</strong>
				</time>
				<div className="min-w-0 grow [overflow-wrap:anywhere]">
					<div className="flex items-center justify-between gap-1">
						<h3 className="font-semibold leading-snug">{event.title}</h3>
						<ChevronRight
							size={16}
							className="shrink-0 text-muted-foreground"
							aria-hidden
						/>
					</div>
					<p className="mt-1 text-sm text-muted-foreground">
						{format(date, "EEE")} ·{" "}
						{slots
							.map((slot) => formatTimeRange(slot.startTime, slot.endTime))
							.join(", ")}
					</p>
					<p className="text-sm text-muted-foreground">{event.location}</p>
					{signup ? <Progress status={signup.status} /> : <OpenSpots event={event} />}
				</div>
			</Link>
		</li>
	);
}

export function HomeSignups() {
	const events = useQuery(api.events.listUpcomingEvents, {});
	const signups = useQuery(api.signups.mySignupSummaries, {});
	const [filter, setFilter] = useState<HomeFilter>("Needs staff");
	const today = useTodayInNewYork();

	if (!events || !signups) return <SignupsSkeleton />;
	const mine = new Map(signups.map((signup) => [signup.eventId, signup]));

	const tracked = events
		.filter((event) => event.date >= today && mine.has(event._id))
		.toSorted(
			(a, b) =>
				a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
		);

	const open = needsStaff(events, signups, today, filter);

	return (
		<div className="grid items-start gap-6 pt-2 lg:grid-cols-2">
			<section className="min-w-0 space-y-3">
				<h2 className="text-lg font-semibold tracking-tight">Your signups</h2>
				<ul className="divide-y rounded-xl border bg-surface">
					{tracked.length === 0 && (
						<li className="p-4 text-sm text-muted-foreground">
							Your requests will appear here when you sign up for an event.
						</li>
					)}
					{tracked.map((event) => (
						<EventRow key={event._id} event={event} signup={mine.get(event._id)} />
					))}
				</ul>
			</section>
			<section className="min-w-0 space-y-3">
				<h2 className="text-lg font-semibold tracking-tight">Needs staff</h2>
				<div className="flex flex-wrap gap-1">
					{filters.map((choice) => (
						<Button
							key={choice}
							variant={choice === filter ? "default" : "outline"}
							className="grow rounded-full px-2 text-xs sm:text-sm"
							onClick={() => setFilter(choice)}
							aria-pressed={filter === choice}
						>
							{choice}
						</Button>
					))}
				</div>
				<p className="text-sm text-muted-foreground">
					Pending requests don’t hold spots.
				</p>
				<ul className="divide-y rounded-xl border bg-surface">
					{open.length === 0 && (
						<li className="p-4 text-sm text-muted-foreground">
							No open events for this filter.
						</li>
					)}
					{open.map((event) => (
						<EventRow key={event._id} event={event} />
					))}
				</ul>
			</section>
		</div>
	);
}
