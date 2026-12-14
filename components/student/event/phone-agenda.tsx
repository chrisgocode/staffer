"use client";

import { addDays, endOfWeek, format, parseISO } from "date-fns";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import type { Event, SignupSummary } from "@/lib/types";
import { UpcomingEventsList } from "./upcoming-events-list";

const filters = ["All", "Available", "This week"] as const;

export function PhoneAgenda({
	events, signups, onOpen, calendar, preview,
}: {
	events: Event[];
	signups: SignupSummary[];
	onOpen: (event: Event) => void;
	calendar?: ReactNode;
	preview?: ReactNode;
}) {
	const today = useTodayInNewYork();
	const [showCalendar, setShowCalendar] = useState(false);
	const [filter, setFilter] = useState<string>("All");
	const start = parseISO(today);
	const sunday = format(endOfWeek(start, { weekStartsOn: 1 }), "yyyy-MM-dd");

	const upcoming = events.filter((item) => item.date >= today)
		.toSorted((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

	const mine = new Set(signups.map((signup) => signup.eventId));

	const visible = upcoming.filter((item) => {
		if (filter === "Available") return item.spotsAvailable > 0 && !mine.has(item._id);

		if (filter === "This week") return item.date <= sunday;

		return filter === "All" || item.date === filter;
	});

	const next = upcoming.at(0);

	return (
		<div className="space-y-4">
			<div className="grid grid-cols-2 rounded-xl bg-muted p-1">
				{["Agenda", "Calendar"].map((mode) => (
					<Button key={mode} variant="ghost" aria-pressed={showCalendar === (mode === "Calendar")}
						className="aria-pressed:bg-surface aria-pressed:shadow-sm"
						onClick={() => setShowCalendar(mode === "Calendar")}>{mode}</Button>
				))}
			</div>
			{showCalendar ? calendar : (
				<>
					<div className="grid grid-cols-7 overflow-x-auto">
						{Array.from({ length: 7 }, (_, index) => {
							const date = addDays(start, index);
							const key = format(date, "yyyy-MM-dd");
							const hasEvent = upcoming.some((item) => item.date === key);

							return (
								<button key={key} type="button" aria-pressed={key === filter}
									className="flex min-w-11 flex-col items-center gap-1 rounded-lg py-2 text-xs aria-pressed:bg-accent-soft aria-pressed:text-primary"
									onClick={() => setFilter(filter === key ? "All" : key)}>
									{index === 0 ? "Today" : format(date, "EEE")}
									<span className="text-base font-semibold">{format(date, "d")}</span>
									<span className="sr-only">{format(date, "MMMM")}{hasEvent ? ", events scheduled" : ""}</span>
									<span className={hasEvent ? "size-1 rounded-full bg-primary" : "size-1"} />
								</button>
							);
						})}
					</div>
					<div className="flex gap-1">
						{filters.map((label) => (
							<Button key={label} className="grow rounded-full px-2" aria-pressed={filter === label}
								variant={filter === label ? "default" : "outline"} onClick={() => setFilter(label)}>
								{label}
							</Button>
						))}
					</div>
					{preview ?? (visible.length ? (
						<UpcomingEventsList key={filter} events={visible} signups={signups} onEventClick={onOpen} />
					) : (
						<section className="space-y-2 rounded-xl border bg-surface p-4">
							<h2 className="font-semibold">{next ? "No matching events" : "No upcoming events"}</h2>
							{next ? (
								<Button variant="link" className="h-auto min-h-11 max-w-full whitespace-normal px-0 text-left"
									onClick={() => onOpen(next)}>Next event · {format(parseISO(next.date), "MMM d")} · {next.title}</Button>
							) : <p className="text-sm text-muted-foreground">New events will appear here when staff post them.</p>}
						</section>
					))}
				</>
			)}
		</div>
	);
}
