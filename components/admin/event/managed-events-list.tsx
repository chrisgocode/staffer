"use client";

import { format } from "date-fns";
import { ChevronRight, Edit } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Id } from "@/convex/_generated/dataModel";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import { formatTimeRange, parseLocalDate } from "@/lib/date-utils";
import { type EventSegment, eventSegments, segments, staffing } from "@/lib/event-list";
import type { Event } from "@/lib/types";

type ManagedEvent = Event & { pendingCount: number };

const EMPTY: Record<EventSegment, string> = {
	Upcoming: "No upcoming events",
	Past: "No past events",
};

export function ManagedEventsList({
	events,
	onEditEvent,
}: {
	events: ManagedEvent[];
	onEditEvent: (id: Id<"events">) => void;
}) {
	const today = useTodayInNewYork();
	const [segment, setSegment] = useState<string>("Upcoming");
	const listed = eventSegments(events, today);

	return (
		<Card>
			<CardContent>
				<Tabs value={segment} onValueChange={setSegment}>
					<TabsList className="grid w-full grid-cols-2">
						{segments.map((name) => (
							<TabsTrigger key={name} value={name} className="min-h-11">
								{name}
							</TabsTrigger>
						))}
					</TabsList>
					{segments.map((name) => (
						<TabsContent key={name} value={name} className="mt-3">
							{listed[name].length === 0 ? (
								<p className="py-8 text-center text-sm text-muted-foreground">
									{EMPTY[name]}
								</p>
							) : (
								<ul className="-mx-3 divide-y divide-border">
									{listed[name].map((event) => (
										<EventRow key={event._id} event={event} onEdit={onEditEvent} />
									))}
								</ul>
							)}
						</TabsContent>
					))}
				</Tabs>
			</CardContent>
		</Card>
	);
}

function EventRow({
	event,
	onEdit,
}: {
	event: ManagedEvent;
	onEdit: (id: Id<"events">) => void;
}) {
	const date = parseLocalDate(event.date);
	const { label, filled, pending } = staffing(event);

	return (
		<li className="relative flex items-start gap-3 p-3 hover:bg-muted/50">
			<time
				dateTime={event.date}
				className="flex w-11 shrink-0 flex-col rounded-md bg-muted py-1 text-center text-xs uppercase text-muted-foreground"
			>
				{format(date, "MMM")}
				<strong className="text-lg text-foreground">{format(date, "d")}</strong>
			</time>
			<div className="min-w-0 grow [overflow-wrap:anywhere]">
				<h3 className="font-semibold leading-snug">
					<Link
						href={`/admin/event/${event._id}`}
						className="flex min-h-11 items-center after:absolute after:inset-0 after:content-['']"
					>
						{event.title}
					</Link>
				</h3>
				<p className="text-sm text-muted-foreground">
					{format(date, "EEE")} · {formatTimeRange(event.startTime, event.endTime)}
				</p>
				<p className="text-sm text-muted-foreground">{event.location}</p>
				<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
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
					{pending && (
						<span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">
							{pending}
						</span>
					)}
				</div>
			</div>
			<div className="relative z-10 flex shrink-0 items-center">
				<Button
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label={`Edit ${event.title}`}
					onClick={() => onEdit(event._id)}
				>
					<Edit className="h-4 w-4" />
				</Button>
				<ChevronRight size={16} className="text-muted-foreground" aria-hidden />
			</div>
		</li>
	);
}
