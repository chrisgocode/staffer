"use client";

import {
	Calendar,
	ChevronLeft,
	ChevronRight,
	ChevronsLeft,
	ChevronsRight,
	Clock,
	Edit,
	MapPin,
	SlidersHorizontal,
	Trash2,
	Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import type { Id } from "@/convex/_generated/dataModel";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import { formatTimeRange, parseLocalDate } from "@/lib/date-utils";
import { eventPhase } from "@/lib/event-phase";
import type { Event } from "@/lib/types";

function formatEventDate(dateStr: string) {
	return parseLocalDate(dateStr).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	});
}

interface EventManagementListProps {
	events: Event[];
	onEventClick: (event: Event) => void;
	onDeleteEvent: (eventId: Id<"events">) => void;
	getPendingCount: (eventId: Id<"events">) => number;
	isEnlarged?: boolean;
}

export function EventManagementList({
	events,
	onEventClick,
	onDeleteEvent,
	getPendingCount,
	isEnlarged = false,
}: EventManagementListProps) {
	const router = useRouter();
	const [selectedMonths, setSelectedMonths] = useState<number[]>([]);
	const [showNeedsStaff, setShowNeedsStaff] = useState(false);
	const [currentPage, setCurrentPage] = useState(1);
	const [pageInput, setPageInput] = useState("1");
	const EVENTS_PER_PAGE = 4;

	const today = useTodayInNewYork();

	const upcomingEvents = events
		.filter((event) => {
			const eventDate = parseLocalDate(event.date);

			if (eventPhase(event, today) === "past") return false;

			if (
				selectedMonths.length > 0 &&
				!selectedMonths.includes(eventDate.getMonth())
			) {
				return false;
			}

			if (showNeedsStaff && event.spotsAvailable === 0) {
				return false;
			}

			return true;
		})
		.toSorted(
			(a, b) =>
				parseLocalDate(a.date).getTime() - parseLocalDate(b.date).getTime(),
		);

	const monthNames = [
		"January",
		"February",
		"March",
		"April",
		"May",
		"June",
		"July",
		"August",
		"September",
		"October",
		"November",
		"December",
	];

	const availableMonths = Array.from(
		new Set(
			events
				.filter((event) => eventPhase(event, today) === "upcoming")
				.map((event) => parseLocalDate(event.date).getMonth()),
		),
	).toSorted((a, b) => a - b);

	const toggleMonth = (month: number) => {
		setSelectedMonths((prev) =>
			prev.includes(month) ? prev.filter((m) => m !== month) : [...prev, month],
		);
		setCurrentPage(1);
		setPageInput("1");
	};

	const activeFilterCount = selectedMonths.length + (showNeedsStaff ? 1 : 0);

	const totalPages = Math.ceil(upcomingEvents.length / EVENTS_PER_PAGE);
	const startIndex = (currentPage - 1) * EVENTS_PER_PAGE;
	const endIndex = startIndex + EVENTS_PER_PAGE;
	const paginatedEvents = upcomingEvents.slice(startIndex, endIndex);
	const displayEvents = isEnlarged ? upcomingEvents : paginatedEvents;

	const navigateToPage = (value: string) => {
		const pageNum = Number.parseInt(value);

		if (isNaN(pageNum) || value.trim() === "") {
			toast.error("Please enter a valid number");
			setPageInput(currentPage.toString());

			return;
		}

		if (pageNum < 1 || pageNum > totalPages) {
			toast.error(`Please enter a number between 1 and ${totalPages}`);
			setPageInput(currentPage.toString());

			return;
		}

		setCurrentPage(pageNum);
		setPageInput(pageNum.toString());
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter") {
			navigateToPage(pageInput);
		}
	};

	return (
		<Card>
			<CardHeader>
				<div className="flex items-center justify-between">
					<CardTitle>Event Management</CardTitle>
					<Popover>
						<PopoverTrigger asChild>
							<Button
								variant="outline"
								size="sm"
								className="gap-2 bg-transparent"
							>
								<SlidersHorizontal className="h-4 w-4" />
								Filters
								{activeFilterCount > 0 && (
									<Badge
										variant="secondary"
										className="ml-1 px-1.5 py-0 text-xs"
									>
										{activeFilterCount}
									</Badge>
								)}
							</Button>
						</PopoverTrigger>
						<PopoverContent className="w-64" align="end">
							<div className="space-y-4">
								<div>
									<h4 className="font-medium text-sm mb-3">Filter by Month</h4>
									<div className="space-y-2">
										{availableMonths.map((month) => (
											<div key={month} className="flex items-center space-x-2">
												<Checkbox
													id={`month-${month}`}
													checked={selectedMonths.includes(month)}
													onCheckedChange={() => toggleMonth(month)}
												/>
												<Label
													htmlFor={`month-${month}`}
													className="text-sm font-normal cursor-pointer"
												>
													{monthNames[month]}
												</Label>
											</div>
										))}
									</div>
								</div>
								<div className="border-t pt-4">
									<div className="flex items-center space-x-2">
										<Checkbox
											id="needs-staff"
											checked={showNeedsStaff}
											onCheckedChange={(checked) => {
												setShowNeedsStaff(checked === true);
												setCurrentPage(1);
												setPageInput("1");
											}}
										/>
										<Label
											htmlFor="needs-staff"
											className="text-sm font-normal cursor-pointer"
										>
											Needs Staff
										</Label>
									</div>
								</div>
								{activeFilterCount > 0 && (
									<Button
										variant="ghost"
										size="sm"
										className="w-full"
										onClick={() => {
											setSelectedMonths([]);
											setShowNeedsStaff(false);
											setCurrentPage(1);
											setPageInput("1");
										}}
									>
										Clear Filters
									</Button>
								)}
							</div>
						</PopoverContent>
					</Popover>
				</div>
			</CardHeader>
			<CardContent className={isEnlarged ? "" : "space-y-3"}>
				{upcomingEvents.length === 0 && (
					<p className="text-sm text-muted-foreground">
						{activeFilterCount > 0
							? "No events match your filters"
							: "No upcoming events"}
					</p>
				)}
				{upcomingEvents.length > 0 && isEnlarged && (
					<div className="flex overflow-x-auto gap-4 pb-4">
						{displayEvents.map((event) => {
							const pendingCount = getPendingCount(event._id);
							const filledSpots = event.spotsTotal - event.spotsAvailable;

							return (
								<div
									key={event._id}
									className="min-w-[350px] flex-shrink-0 p-4 rounded-lg border border-border hover:bg-muted/50 transition-colors cursor-pointer relative"
								>
									<div className="flex items-start justify-between gap-2 mb-3">
										<div>
											<h3 className="font-semibold text-base mb-1">
												<button
													type="button"
													onClick={() => onEventClick(event)}
													className="inline-flex min-h-11 items-center text-left after:absolute after:inset-0 after:content-['']"
												>
													{event.title}
												</button>
											</h3>
											{pendingCount > 0 && (
												<Badge variant="secondary" className="text-xs">
													{pendingCount} pending approval
													{pendingCount > 1 ? "s" : ""}
												</Badge>
											)}
										</div>
										<div className="relative z-10 flex gap-2">
											<Button
												variant="ghost"
												size="icon"
												aria-label="Edit event"
												onClick={(e) => {
													e.stopPropagation();
													router.push(`/admin/event/${event._id}?edit=1`);
												}}
											>
												<Edit className="h-4 w-4" />
											</Button>
											<Button
												variant="ghost"
												size="icon"
												aria-label="Delete event"
												onClick={(e) => {
													e.stopPropagation();
													onDeleteEvent(event._id);
												}}
											>
												<Trash2 className="h-4 w-4 text-destructive" />
											</Button>
										</div>
									</div>
									<div className="space-y-1.5 text-sm">
										<div className="flex items-center gap-2 text-muted-foreground">
											<Calendar className="h-3.5 w-3.5" />
											<span>{formatEventDate(event.date)}</span>
										</div>
										<div className="flex items-center gap-2 text-muted-foreground">
											<Clock className="h-3.5 w-3.5" />
											<span>
												{formatTimeRange(event.startTime, event.endTime)}
											</span>
										</div>
										<div className="flex items-center gap-2 text-muted-foreground">
											<MapPin className="h-3.5 w-3.5" />
											<span>{event.location}</span>
										</div>
										<div className="flex items-center gap-2 text-muted-foreground">
											<Users className="h-3.5 w-3.5" />
											<span>
												{filledSpots}/{event.spotsTotal} spots filled
											</span>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				)}
				{upcomingEvents.length > 0 &&
					!isEnlarged &&
					displayEvents.map((event) => {
						const pendingCount = getPendingCount(event._id);
						const filledSpots = event.spotsTotal - event.spotsAvailable;

						return (
							<div
								key={event._id}
								className="p-4 rounded-lg border border-border hover:bg-muted/50 transition-colors cursor-pointer relative"
							>
								<div className="flex items-start justify-between gap-2 mb-3">
									<div>
										<h3 className="font-semibold text-base mb-1">
											<button
												type="button"
												onClick={() => onEventClick(event)}
												className="inline-flex min-h-11 items-center text-left after:absolute after:inset-0 after:content-['']"
											>
												{event.title}
											</button>
										</h3>
										{pendingCount > 0 && (
											<Badge variant="secondary" className="text-xs">
												{pendingCount} pending approval
												{pendingCount > 1 ? "s" : ""}
											</Badge>
										)}
									</div>
									<div className="relative z-10 flex gap-2">
										<Button
											variant="ghost"
											size="icon"
											aria-label="Edit event"
											onClick={(e) => {
												e.stopPropagation();
												router.push(`/admin/event/${event._id}?edit=1`);
											}}
										>
											<Edit className="h-4 w-4" />
										</Button>
										<Button
											variant="ghost"
											size="icon"
											aria-label="Delete event"
											onClick={(e) => {
												e.stopPropagation();
												onDeleteEvent(event._id);
											}}
										>
											<Trash2 className="h-4 w-4 text-destructive" />
										</Button>
									</div>
								</div>
								<div className="space-y-1.5 text-sm">
									<div className="flex items-center gap-2 text-muted-foreground">
										<Calendar className="h-3.5 w-3.5" />
										<span>{formatEventDate(event.date)}</span>
									</div>
									<div className="flex items-center gap-2 text-muted-foreground">
										<Clock className="h-3.5 w-3.5" />
										<span>
											{formatTimeRange(event.startTime, event.endTime)}
										</span>
									</div>
									<div className="flex items-center gap-2 text-muted-foreground">
										<MapPin className="h-3.5 w-3.5" />
										<span>{event.location}</span>
									</div>
									<div className="flex items-center gap-2 text-muted-foreground">
										<Users className="h-3.5 w-3.5" />
										<span>
											{filledSpots}/{event.spotsTotal} spots filled
										</span>
									</div>
								</div>
							</div>
						);
					})}

				{!isEnlarged && totalPages > 1 && (
					<div className="flex items-center justify-center gap-2 pt-4 border-t">
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								setCurrentPage(1);
								setPageInput("1");
							}}
							disabled={currentPage === 1}
							className="px-2"
						>
							<ChevronsLeft className="h-4 w-4" />
						</Button>

						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								const newPage = currentPage - 1;
								setCurrentPage(newPage);
								setPageInput(newPage.toString());
							}}
							disabled={currentPage === 1}
							className="px-2"
						>
							<ChevronLeft className="h-4 w-4" />
						</Button>

						<div className="flex items-center gap-2">
							<Input
								type="text"
								value={pageInput}
								onChange={(e) => setPageInput(e.target.value)}
								onBlur={() => navigateToPage(pageInput)}
								onKeyDown={handleKeyDown}
								className="w-12 h-8 text-center"
							/>
							<span className="text-sm text-muted-foreground">
								of {totalPages}
							</span>
						</div>

						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								const newPage = currentPage + 1;
								setCurrentPage(newPage);
								setPageInput(newPage.toString());
							}}
							disabled={currentPage === totalPages}
							className="px-2"
						>
							<ChevronRight className="h-4 w-4" />
						</Button>

						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								setCurrentPage(totalPages);
								setPageInput(totalPages.toString());
							}}
							disabled={currentPage === totalPages}
							className="px-2"
						>
							<ChevronsRight className="h-4 w-4" />
						</Button>
					</div>
				)}
			</CardContent>
		</Card>
	);
}
