import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, CalendarX2, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { fitFilterView } from "@/lib/fit-filter";

type Empty = Extract<ReturnType<typeof fitFilterView>, { kind: "noSchedule" | "noneOpen" | "noneFit" }>;

const scheduleLink = "/student/settings#schedule";

function Panel({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
	return (
		<section aria-labelledby="fit-empty-title" className="max-w-xl rounded-xl border bg-surface p-5 sm:p-6">
			<div className="mb-3 grid size-10 place-items-center rounded-full bg-accent-soft text-primary">{icon}</div>
			<h2 id="fit-empty-title" className="text-lg font-semibold">{title}</h2>
			{children}
		</section>
	);
}

function Reasons({ view, onShowAll }: { view: Extract<Empty, { kind: "noneFit" }>; onShowAll: () => void }) {
	const largest = view.reasons[0].count;

	return (
		<>
			<ul className="mt-4 grid gap-3">
				{view.reasons.map(({ source, count, text }) => (
					<li key={source} className="grid gap-1.5">
						<span className="text-sm">{text}</span>
						<span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-accent-soft">
							<span className="block h-full rounded-full bg-primary"
								style={{ width: `${(count / largest) * 100}%` }} />
						</span>
					</li>
				))}
			</ul>
			<p className="mt-4 text-sm text-muted-foreground">
				Many events let you sign up for just the hours that work.
				{view.missingSchedule && " Events on dates without a class schedule are hidden too."}
			</p>
			<div className="mt-4 flex flex-wrap gap-2">
				{view.missingSchedule ? (
					<>
						<Button asChild className="min-h-11"><Link href={scheduleLink}>Add class schedule</Link></Button>
						<Button variant="outline" className="min-h-11" onClick={onShowAll}>Show all events</Button>
					</>
				) : (
					<>
						<Button className="min-h-11" onClick={onShowAll}>Show all events</Button>
						{view.reasons.some(({ source }) => source === "preference") && (
							<Button asChild variant="outline" className="min-h-11"><Link href="/student/settings#preferences">Edit time off</Link></Button>
						)}
					</>
				)}
			</div>
		</>
	);
}

export function FitFilterEmpty({ view, onShowAll }: { view: Empty; onShowAll: () => void }) {
	if (view.kind === "noSchedule") {
		return (
			<Panel icon={<GraduationCap aria-hidden className="size-5" />} title="Add your class schedule to see what fits">
				<p className="mt-1 text-sm text-muted-foreground">
					Events are checked against your classes, confirmed work and time off. Upload yours from Student Link to use this filter.
				</p>
				<div className="mt-4 flex flex-wrap gap-2">
					<Button asChild className="min-h-11"><Link href={scheduleLink}>Add class schedule</Link></Button>
					<Button variant="outline" className="min-h-11" onClick={onShowAll}>Show all events</Button>
				</div>
			</Panel>
		);
	}

	if (view.kind === "noneOpen") {
		return (
			<Panel icon={<CalendarDays aria-hidden className="size-5" />} title="No open events right now">
				<p className="mt-1 text-sm text-muted-foreground">
					Upcoming events are full or you have already asked to work them. New events appear here when staff post them.
				</p>
				<Button variant="outline" className="mt-4 min-h-11" onClick={onShowAll}>Show all events</Button>
			</Panel>
		);
	}

	return (
		<Panel icon={<CalendarX2 aria-hidden className="size-5" />} title="No open events fit your whole schedule">
			<Reasons view={view} onShowAll={onShowAll} />
		</Panel>
	);
}
