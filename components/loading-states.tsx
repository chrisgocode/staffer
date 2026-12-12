import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function Rows() {
	return (
		<div className="divide-y rounded-xl border bg-surface">
			{["w-3/5", "w-2/5", "w-1/2"].map((width) => (
				<div key={width} className="flex items-center gap-3 p-4">
					<Skeleton className="size-10 shrink-0 rounded-lg" />
					<div className="grow space-y-2">
						<Skeleton className={cn("h-4", width)} />
						<Skeleton className="h-3 w-4/5" />
					</div>
				</div>
			))}
		</div>
	);
}

export function ListSkeleton() {
	return (
		<LoadingRegion className="space-y-3">
			<Skeleton className="h-6 w-36" />
			<Rows />
		</LoadingRegion>
	);
}

export function SummarySkeleton() {
	return (
		<LoadingRegion className="space-y-4 rounded-xl border bg-surface p-5">
			<Skeleton className="h-4 w-28" />
			<Skeleton className="h-7 w-2/3 max-w-xs" />
			<Skeleton className="h-4 w-4/5 max-w-md" />
		</LoadingRegion>
	);
}

export function HomeSkeleton() {
	return (
		<div className="space-y-4">
			<ListSkeleton />
			<SummarySkeleton />
			<Skeleton className="h-11 w-36" />
			<SignupsSkeleton />
		</div>
	);
}

export function SignupsSkeleton() {
	return (
		<div className="grid gap-6 pt-2 lg:grid-cols-2">
			<ListSkeleton />
			<ListSkeleton />
		</div>
	);
}

function CalendarGrid({ weekdays = false }: { weekdays?: boolean }) {
	return (
		<div className="space-y-5 rounded-xl border bg-surface p-4">
			<div className="flex items-center justify-between">
				<Skeleton className="h-6 w-32" />
				<Skeleton className="h-10 w-24" />
			</div>
			<div className={cn("grid gap-1.5", weekdays ? "grid-cols-5" : "grid-cols-7")}>
				{Array.from({ length: weekdays ? 25 : 35 }, (_, day) => (
					<Skeleton key={day} className="h-10 sm:h-16" />
				))}
			</div>
		</div>
	);
}

export function EventsSkeleton({ managed = false }: { managed?: boolean }) {
	return (
		<LoadingRegion className="space-y-6">
			<Skeleton className="h-5 w-4/5 max-w-sm" />
			<div className="grid items-start gap-6 lg:grid-cols-3">
				<div className={cn("hidden lg:col-span-2", managed ? "lg:block" : "md:block")}>
					<CalendarGrid />
				</div>
				{!managed && <Skeleton className="h-32 rounded-xl md:hidden" />}
				<Rows />
			</div>
		</LoadingRegion>
	);
}

export function ScheduleSkeleton({ editor = false }: { editor?: boolean }) {
	return (
		<LoadingRegion className="space-y-4">
			<div className="flex justify-between gap-3">
				<Skeleton className="h-11 w-40" />
				<Skeleton className="h-11 w-28" />
			</div>
			<div className="space-y-4 md:hidden">
				<Skeleton className={cn("w-full rounded-xl", editor ? "h-11" : "h-20")} />
				<Rows />
			</div>
			<div className={cn("hidden gap-6 md:grid", editor && "lg:grid-cols-[280px_1fr]")}>
				{editor && <Rows />}
				<CalendarGrid weekdays={editor} />
			</div>
		</LoadingRegion>
	);
}

export function TodaySkeleton() {
	return (
		<div className="space-y-6 pt-2">
			<div className="grid grid-cols-3 gap-2 sm:gap-3">
				{["pending", "events", "staff"].map((key) => (
					<div key={key} className="space-y-2 rounded-xl border bg-surface p-3 sm:p-4">
						<Skeleton className="h-6 w-8" />
						<Skeleton className="h-4 w-4/5" />
					</div>
				))}
			</div>
			<ListSkeleton />
		</div>
	);
}

export function EventDetailSkeleton() {
	return (
		<div className="max-w-3xl space-y-6">
			<Skeleton className="h-11 w-24" />
			<SummarySkeleton />
			<ListSkeleton />
		</div>
	);
}

export function ProfileSkeleton({ admin = false }: { admin?: boolean }) {
	return (
		<div className={cn("space-y-8", admin ? "mx-auto max-w-4xl" : "max-w-2xl")}>
			<LoadingRegion className="space-y-3">
				<Skeleton className="h-5 w-28" />
				<div className="flex items-center gap-4 rounded-xl border bg-surface p-5">
					<Skeleton className="size-16 shrink-0 rounded-full" />
					<div className="grow space-y-3">
						<Skeleton className="h-5 w-1/2" />
						<Skeleton className="h-4 w-3/4" />
					</div>
				</div>
			</LoadingRegion>
			{!admin && (
				<>
					<SummarySkeleton />
					<ListSkeleton />
				</>
			)}
		</div>
	);
}
