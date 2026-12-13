import { format, parseISO } from "date-fns";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TicketTone = "open" | "covered" | "offered" | "changed";

const STUBS = {
	open: "bg-warn-soft text-warn",
	covered: "bg-ok-soft text-ok",
	offered: "bg-accent-soft text-primary",
	changed: "bg-muted text-muted-foreground",
} satisfies Record<TicketTone, string>;

export function CoverageTicket({ date, tone, children }: { date: string; tone: TicketTone; children: ReactNode }) {
	const day = parseISO(date);

	return (
		<article className="relative flex h-full min-w-0 overflow-hidden rounded-xl border bg-surface">
			<div aria-hidden className={cn("flex w-16 shrink-0 flex-col items-center justify-center py-3 leading-none", STUBS[tone])}>
				<span className="text-xs font-semibold">{format(day, "EEE")}</span>
				<span className="my-1 text-3xl font-bold tracking-tight tabular-nums">{format(day, "d")}</span>
				<span className="text-xs">{format(day, "MMM")}</span>
			</div>
			<div aria-hidden className="relative border-l-2 border-dashed border-muted-foreground/40">
				<span className="absolute -top-3 left-[-13px] size-6 rounded-full border bg-background" />
				<span className="absolute -bottom-3 left-[-13px] size-6 rounded-full border bg-background" />
			</div>
			<div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
				<span className="sr-only">{format(day, "EEEE, MMMM d")}</span>
				{children}
			</div>
		</article>
	);
}
