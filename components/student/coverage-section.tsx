"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { format, parseISO } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";
import { CoverageTicket } from "@/components/coverage-ticket";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { undoLabel } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import { askableShifts, requestStatus, requestTone } from "@/lib/coverage-requests";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { formatTimeRange } from "@/lib/date-utils";
import { cn } from "@/lib/utils";

type Coverage = FunctionReturnType<typeof api.coverage.listForStudent>;

export function CoverageNote({ note, onChange }: { note: string; onChange: (note: string) => void }) {
	return (
		<div className="grid gap-2">
			<Label htmlFor="coverage-note">Note for coworkers (optional)</Label>
			<Textarea id="coverage-note" maxLength={200} value={note} onChange={(event) => onChange(event.target.value)} />
			<p className="text-sm text-muted-foreground">Coworkers who are free then can offer to take it. An admin confirms who does.</p>
		</div>
	);
}

function AskSheet({ open, onOpenChange, mine }: { open: boolean; onOpenChange: (open: boolean) => void; mine: Coverage["mine"] }) {
	const work = useQuery(api.upcomingWork.getMyUpcomingWork, open ? { days: 28 } : "skip");
	const requestCoverage = useMutation(api.coverage.requestCoverage);
	const [choice, setChoice] = useState("");
	const [note, setNote] = useState("");
	const [problem, setProblem] = useState("");
	const shifts = askableShifts(work?.items ?? [], mine);
	const chosen = shifts.find((shift) => `${shift.shiftId}|${shift.date}` === choice);

	const submit = async () => {
		if (!chosen?.shiftId) return;

		try {
			await requestCoverage({ shiftId: chosen.shiftId, date: chosen.date, note });
			setChoice("");
			setNote("");
			setProblem("");
			onOpenChange(false);
		} catch (cause) {
			setProblem(getConvexErrorMessage(cause, "Couldn't send the request. Try again."));
		}
	};

	return (
		<ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Ask for coverage"
			footer={<Button className="min-h-11 w-full" disabled={!chosen} onClick={() => void submit()}>Send request</Button>}>
			<fieldset className="space-y-2">
				<legend className="mb-3 text-sm text-muted-foreground">Which shift can't you make?</legend>
				{work !== undefined && shifts.length === 0 && <p className="text-sm">You have no shifts in the next four weeks.</p>}
				<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
					{shifts.map((shift) => {
						const value = `${shift.shiftId}|${shift.date}`;
						const day = parseISO(shift.date);

						return (
							<label key={value} className="relative flex min-h-11 cursor-pointer flex-col rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-accent-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
								<input type="radio" name="coverage-shift" value={value} checked={choice === value} onChange={() => setChoice(value)} className="absolute inset-0 cursor-pointer appearance-none rounded-lg focus-visible:outline-none" />
								<span className="text-sm font-semibold">{format(day, "EEE, MMM d")}</span>
								<span className="text-sm text-muted-foreground tabular-nums">{formatTimeRange(shift.startTime, shift.endTime)}</span>
							</label>
						);
					})}
				</div>
			</fieldset>
			{chosen && <div className="mt-5"><CoverageNote note={note} onChange={setNote} /></div>}
			{problem && <p role="alert" className="mt-3 text-sm text-destructive">{problem}</p>}
		</ResponsiveSheet>
	);
}

function OfferTicket({ request }: { request: Coverage["open"][number] }) {
	const offer = useMutation(api.coverage.offerCoverage);
	const withdraw = useMutation(api.coverage.withdrawOffer);
	const pass = useMutation(api.coverage.passOnCoverage);
	const undoPass = useMutation(api.coverage.undoPassOnCoverage);
	const [problem, setProblem] = useState("");

	const act = async () => {
		try {
			setProblem("");
			await (request.offered ? withdraw : offer)({ requestId: request._id });
		} catch (cause) {
			setProblem(getConvexErrorMessage(cause, "Couldn't save that. Try again."));
		}
	};

	const hide = async () => {
		try {
			await pass({ requestId: request._id });
			toast.success("You won't see this request again", {
				description: `${request.requester}, ${format(parseISO(request.date), "EEE, MMM d")}`,
				duration: 8000,
				action: {
					label: undoLabel,
					onClick: () => {
						undoPass({ requestId: request._id }).catch((cause: unknown) =>
							toast.error(getConvexErrorMessage(cause, "Couldn't bring the request back")),
						);
					},
				},
			});
		} catch (cause) {
			setProblem(getConvexErrorMessage(cause, "Couldn't hide that. Try again."));
		}
	};

	return (
		<CoverageTicket date={request.date} tone={request.offered ? "offered" : "open"}>
			<p className="font-semibold">{request.requester} needs cover</p>
			<p className="text-sm tabular-nums">{formatTimeRange(request.startTime, request.endTime)}</p>
			{request.note && <p className="line-clamp-2 text-sm text-muted-foreground">“{request.note}”</p>}
			{request.offered && <p className="text-sm font-medium text-primary">You offered. An admin will confirm.</p>}
			{problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
			<div className="mt-auto flex flex-wrap gap-2 pt-1">
				<Button size="sm" variant={request.offered ? "ghost" : "outline"} className="min-h-11" onClick={() => void act()}>
					{request.offered ? "Withdraw offer" : "Offer to cover"}
				</Button>
				{!request.offered && (
					<Button size="sm" variant="ghost" className="min-h-11" aria-label={`Not for me: ${request.requester}'s shift`} onClick={() => void hide()}>
						Not for me
					</Button>
				)}
			</div>
		</CoverageTicket>
	);
}

function MineTicket({ request }: { request: Coverage["mine"][number] }) {
	const cancel = useMutation(api.coverage.cancelCoverage);
	const tone = requestTone(request);

	return (
		<CoverageTicket date={request.date} tone={tone}>
			<p className="font-semibold">Your shift</p>
			<p className="text-sm tabular-nums">{formatTimeRange(request.startTime, request.endTime)}</p>
			<p className={cn("text-sm", { open: "text-muted-foreground", covered: "font-medium text-ok", changed: "font-medium text-warn" }[tone])}>
				{requestStatus(request)}
			</p>
			{request.status === "OPEN" && (
				<Button size="sm" variant="ghost" className="mt-auto min-h-11 self-start" onClick={() => void cancel({ requestId: request._id })}>
					Withdraw request
				</Button>
			)}
		</CoverageTicket>
	);
}

const TICKET = "w-[85%] max-w-sm shrink-0 snap-start only:w-full only:max-w-none md:w-auto md:max-w-none";

const ONE_ROW = "md:max-xl:[&>li:nth-child(n+3)]:hidden xl:[&>li:nth-child(n+4)]:hidden";

export function CoverageSection() {
	const coverage = useQuery(api.coverage.listForStudent);
	const [asking, setAsking] = useState(false);
	const [expanded, setExpanded] = useState(false);

	if (!coverage) return null;

	const ask = (
		<Button variant="outline" className="min-h-11 shrink-0" onClick={() => setAsking(true)}>Ask for coverage</Button>
	);

	const sheet = <AskSheet open={asking} onOpenChange={setAsking} mine={coverage.mine} />;
	const total = coverage.mine.length + coverage.open.length;

	if (total === 0)
		return (
			<section aria-label="Shift coverage" className="mb-4 flex items-center justify-between gap-3">
				<p className="text-sm text-muted-foreground">Can&apos;t make a shift?</p>
				{ask}
				{sheet}
			</section>
		);

	return (
		<section aria-labelledby="coverage-heading" className="mb-6 space-y-3">
			<div className="flex items-center justify-between gap-3">
				<h2 id="coverage-heading" className="text-lg font-semibold tracking-tight">Shift coverage</h2>
				<div className="flex items-center gap-2">
					{total > 2 && (
						<Button variant="ghost" className={cn("hidden min-h-11 md:inline-flex", total === 3 && "xl:hidden")} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
							{expanded ? "Show less" : `Show all ${total}`}
						</Button>
					)}
					{ask}
				</div>
			</div>
			<ul className={cn("-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3", !expanded && ONE_ROW)}>
				{coverage.mine.map((request) => <li key={request._id} className={TICKET}><MineTicket request={request} /></li>)}
				{coverage.open.map((request) => <li key={request._id} className={TICKET}><OfferTicket request={request} /></li>)}
			</ul>
			{sheet}
		</section>
	);
}
