"use client";

import { format } from "date-fns";
import { useNewYorkMinute } from "@/hooks/use-today-in-new-york";
import { parseLocalDate } from "@/lib/date-utils";

export function HomeGreeting() {
	const [date, time] = useNewYorkMinute().split("T");
	const hour = Number(time.slice(0, 2));
	let greeting = "Good morning";

	if (hour >= 18) greeting = "Good evening";
	else if (hour >= 12) greeting = "Good afternoon";

	return (
		<p className="flex flex-wrap items-center justify-between gap-1 text-sm text-muted-foreground">
			<span>{greeting}</span>
			<time dateTime={date}>{format(parseLocalDate(date), "EEEE, MMMM d")}</time>
		</p>
	);
}
