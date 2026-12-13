import { CalendarPlus, Clock3 } from "lucide-react";
import { HomeGreeting } from "@/components/student/home-greeting";
import { ChecklistSkeleton } from "@/components/student/first-run-checklist";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { filters } from "@/lib/home-signups";

export function HomeSkeleton() {
	return (
		<div className="space-y-4">
			<HomeGreeting />
			<NextUpSkeleton />
			<ChecklistSkeleton />
			<Skeleton className="inline-flex h-11 items-center px-4 text-sm font-medium">
				Browse events
			</Skeleton>
			<SignupsSkeleton />
		</div>
	);
}

export function NextUpSkeleton() {
	return (
		<LoadingRegion>
			<section className="grid items-center gap-5 rounded-xl border bg-surface p-4 shadow-sm sm:p-6 lg:grid-cols-[1fr_auto]">
				<div className="min-w-0 space-y-2">
					<div className="flex flex-wrap items-center gap-3">
						<h2 className="text-xs font-semibold uppercase tracking-widest">Next up</h2>
						<span className="inline-flex items-center gap-1 rounded-md bg-foreground/10 px-2 py-1 text-xs text-transparent">
							<Clock3 size={14} />
							Upcoming
						</span>
					</div>
					<Skeleton className="h-[1lh] w-64 max-w-full text-3xl" />
					<Skeleton className="h-6 w-48" />
					<Skeleton className="h-5 w-36" />
				</div>
				<div className="flex flex-wrap gap-2 lg:flex-col">
					<Button variant="secondary" className="grow bg-accent-soft text-primary">
						<CalendarPlus />
						Add to Calendar
					</Button>
					<Button variant="secondary" className="grow">View shifts</Button>
				</div>
			</section>
		</LoadingRegion>
	);
}

function SignupRow({ tracked = false }: { tracked?: boolean }) {
	return (
		<ul className="divide-y rounded-xl border bg-surface">
			<li className="flex items-start gap-3 rounded-xl p-3 sm:p-4">
				<Skeleton className="h-[3.25rem] w-11 shrink-0" />
				<div className="min-w-0 grow">
					<div className="flex items-center justify-between gap-1">
						<Skeleton className="h-[1.375rem] w-3/4" />
						<Skeleton className="size-4" />
					</div>
					<Skeleton className="mt-1 h-5 w-4/5" />
					<Skeleton className="h-5 w-1/2" />
					{tracked ? (
						<div className="mt-2 space-y-1">
							<Skeleton className="h-4 w-44 max-w-full" />
							<Skeleton className="h-4 w-3/5" />
						</div>
					) : (
						<div className="mt-3 flex items-center gap-3">
							<Skeleton className="h-1.5 grow rounded-full" />
							<Skeleton className="h-4 w-20" />
						</div>
					)}
				</div>
			</li>
		</ul>
	);
}

export function SignupsSkeleton() {
	return (
		<LoadingRegion className="grid items-start gap-6 pt-2 lg:grid-cols-2">
			<section className="min-w-0 space-y-3">
				<h2 className="text-lg font-semibold tracking-tight">Your signups</h2>
				<SignupRow tracked />
			</section>
			<section className="min-w-0 space-y-3">
				<h2 className="text-lg font-semibold tracking-tight">Needs staff</h2>
				<div className="flex flex-wrap gap-1">
					{filters.map((choice) => (
						<Button key={choice} className="grow rounded-full px-2 text-xs sm:text-sm">
							{choice}
						</Button>
					))}
				</div>
				<p className="text-sm">Pending requests don’t hold spots.</p>
				<SignupRow />
			</section>
		</LoadingRegion>
	);
}
