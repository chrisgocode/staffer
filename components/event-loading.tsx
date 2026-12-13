"use client";

import { PhoneAgenda } from "@/components/student/event/phone-agenda";
import { usePhone } from "@/hooks/use-phone";

import { ArrowLeft, ChevronRight, Edit, Trash2 } from "lucide-react";
import { ManagedEventsHeader } from "@/components/admin/event/managed-events-header";
import { EventCalendar } from "@/components/event-calendar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

function SegmentTabs({ managed = false }: { managed?: boolean }) {
	const labels = managed ? ["Upcoming", "Past"] : ["Pending", "Scheduled"];

	return (
		<Tabs defaultValue={labels[0]}>
			<TabsList className="grid w-full grid-cols-2">
				{labels.map((label) => (
					<TabsTrigger className={managed ? "min-h-11" : undefined} key={label} value={label}>
						{label}
					</TabsTrigger>
				))}
			</TabsList>
		</Tabs>
	);
}

function EventList({ managed, enlarged }: { managed: boolean; enlarged: boolean }) {
	if (managed)
		return (
			<Card>
				<CardContent>
					<SegmentTabs managed />
					<ul className="-mx-3 mt-5 divide-y">
						<li className="flex items-start gap-3 p-3">
							<Skeleton className="h-[3.25rem] w-11 shrink-0" />
							<div className="min-w-0 grow">
								<div className="flex min-h-11 flex-col justify-center">
									<Skeleton className="h-[1.375rem] w-4/5" />
									{!enlarged && <Skeleton className="hidden h-[1.375rem] w-1/3 lg:block" />}
								</div>
								<Skeleton className="h-5 w-3/4" />
								{!enlarged && <Skeleton className="hidden h-5 w-1/3 lg:block" />}
								<Skeleton className="h-5 w-2/3" />
								<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
									<Skeleton className="h-1.5 min-w-12 grow" />
									<Skeleton className="text-xs font-medium">0 of 2 scheduled</Skeleton>
									<Skeleton className="rounded-full px-2 py-0.5 text-xs font-medium">
										1 pending
									</Skeleton>
								</div>
							</div>
							<div className="flex shrink-0 items-center">
								<Button variant="ghost" size="icon" className="size-11">
									<Edit className="h-4 w-4" />
								</Button>
								<ChevronRight size={16} className="text-muted-foreground" />
							</div>
						</li>
					</ul>
				</CardContent>
			</Card>
		);

	return (
		<Card>
			<CardHeader>
				<CardTitle>Upcoming Events</CardTitle>
			</CardHeader>
			<CardContent>
				<div className={enlarged ? "flex gap-4 overflow-hidden pb-4" : ""}>
					<div className={cn("rounded-lg border p-3", enlarged && "min-w-[300px]")}>
						<div className="mb-2 flex items-start justify-between gap-2">
							<Skeleton className="h-10 w-3/5" />
							<Skeleton className="h-6 w-16" />
						</div>
						<div className="space-y-1">
							<Skeleton className="h-4 w-32" />
							<Skeleton className="h-4 w-40" />
							<Skeleton className="h-4 w-28" />
						</div>
						<Skeleton className="mt-2 h-4 w-24" />
					</div>
				</div>
			</CardContent>
		</Card>
	);
}

export function EventsSkeleton({
	managed = false,
	enlarged = false,
	view = "month",
}: {
	managed?: boolean;
	enlarged?: boolean;
	view?: "month" | "week";
}) {
	const phone = usePhone();

	if (phone && !managed) {
		return (
			<LoadingRegion>
				<PhoneAgenda events={[]} signups={[]} onOpen={() => undefined}
					preview={<EventList managed={false} enlarged={false} />} />
			</LoadingRegion>
		);
	}

	return (
		<LoadingRegion className="space-y-6">
			{managed ? <ManagedEventsHeader /> : <p className="text-muted-foreground">Sign up for Newbury Center events!</p>}
			<div className={cn("grid gap-6", !enlarged && "lg:grid-cols-3")}>
				<div className={cn(managed && "hidden lg:block", !enlarged && "lg:col-span-2")}>
					<EventCalendar
						loading
						events={[]}
						view={view}
						isEnlarged={enlarged}
						onEventClick={() => undefined}
						onEnlargeToggle={() => undefined}
						onViewChange={() => undefined}
					/>
				</div>
				{managed ? (
					<EventList managed enlarged={enlarged} />
				) : (
					<div>
						<EventList managed={false} enlarged={enlarged} />
					</div>
				)}
			</div>
		</LoadingRegion>
	);
}

function NumberTiles({ labels }: { labels: string[] }) {
	return (
		<dl className="grid grid-cols-3 gap-2 sm:gap-3">
			{labels.map((label) => (
				<div
					key={label}
					className="flex flex-col-reverse justify-end rounded-xl border bg-surface p-3 sm:p-4"
				>
					<dt className="text-xs sm:text-sm">
						{label}
					</dt>
					<dd className="text-2xl font-semibold tabular-nums">
						<Skeleton className="w-7">0</Skeleton>
					</dd>
				</div>
			))}
		</dl>
	);
}

export function TodaySkeleton() {
	return (
		<LoadingRegion className="space-y-6 pt-2">
			<NumberTiles labels={["Pending signups", "Need staff this week", "On shift today"]} />
			<section className="space-y-3">
				<h2 className="text-lg font-semibold tracking-tight">Approvals</h2>
				<section className="overflow-hidden rounded-xl border bg-surface">
					<header className="flex flex-col gap-2 border-b bg-muted/50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-4">
						<div>
							<Skeleton className="h-6 w-40" />
							<Skeleton className="h-5 w-56 max-w-full" />
						</div>
						<Button className="pending-action" variant="outline">Approve 1 that fits</Button>
					</header>
					<ul>
						<li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
							<div className="min-w-0 space-y-1">
								<div className="flex flex-wrap items-baseline justify-between gap-x-3 sm:justify-start">
									<Skeleton className="h-6 w-32" />
									<Skeleton className="h-5 w-36" />
								</div>
								<Skeleton className="h-5 w-48" />
							</div>
							<div className="flex shrink-0 gap-2">
								<Button className="pending-action grow sm:w-28 sm:grow-0" variant="outline">Reject</Button>
								<Button className="pending-action grow sm:w-28 sm:grow-0">Approve</Button>
							</div>
						</li>
					</ul>
				</section>
			</section>
		</LoadingRegion>
	);
}

export function EventDetailSkeleton() {
	return (
		<LoadingRegion className="max-w-3xl space-y-6">
			<Button variant="ghost" className="-ml-3 min-h-11">
				<ArrowLeft className="h-4 w-4" />
				Events
			</Button>
			<header className="space-y-4">
				<div className="flex items-start justify-between gap-3">
					<div className="min-w-0 grow">
						<Skeleton className="h-7 w-4/5 max-w-sm" />
						<Skeleton className="mt-1 h-10 max-w-xs sm:h-5" />
						<Skeleton className="h-5 w-36" />
					</div>
					<div className="flex shrink-0 gap-2">
						<Button variant="outline" size="icon" className="size-11">
							<Edit className="h-4 w-4" />
						</Button>
						<Button variant="outline" size="icon" className="size-11">
							<Trash2 className="h-4 w-4 text-destructive" />
						</Button>
					</div>
				</div>
				<NumberTiles labels={["Scheduled", "Pending", "Open"]} />
			</header>
			<Card>
				<CardHeader>
					<CardTitle>Student Signups</CardTitle>
				</CardHeader>
				<CardContent>
					<SegmentTabs />
					<div className="mt-6 space-y-3">
						<Skeleton className="h-11 w-full" />
						<Card>
							<CardContent className="p-4">
								<div className="flex items-start gap-4">
									<Skeleton className="size-12 shrink-0 rounded-full" />
									<div className="min-w-0 flex-1">
										<Skeleton className="h-6 w-2/3" />
										<Skeleton className="h-5 w-4/5" />
										<Skeleton className="my-2 h-6 w-24 rounded-full" />
										<Skeleton className="mb-3 h-5 w-36" />
										<div className="flex gap-2">
											<Skeleton className="h-11 flex-1" />
											<Skeleton className="h-11 flex-1" />
										</div>
									</div>
								</div>
							</CardContent>
						</Card>
					</div>
				</CardContent>
			</Card>
		</LoadingRegion>
	);
}
