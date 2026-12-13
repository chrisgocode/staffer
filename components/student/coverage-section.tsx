"use client";

import { useMutation, useQuery } from "convex/react";
import { format, parseISO } from "date-fns";
import { Check, HandHelping } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { askableShifts, requestStatus } from "@/lib/coverage-requests";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { formatTimeRange } from "@/lib/date-utils";
import { cn } from "@/lib/utils";

type RequestId = Id<"coverageRequests">;

function when(date: string, startTime: string, endTime: string) {
	return `${format(parseISO(date), "EEE, MMM d")}, ${formatTimeRange(startTime, endTime)}`;
}

function AskSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const work = useQuery(api.upcomingWork.getMyUpcomingWork, open ? { days: 28 } : "skip");
	const coverage = useQuery(api.coverage.listForStudent);
	const requestCoverage = useMutation(api.coverage.requestCoverage);
	const [choice, setChoice] = useState("");
	const [note, setNote] = useState("");
	const [problem, setProblem] = useState("");
	const shifts = askableShifts(work?.items ?? [], coverage?.mine ?? []);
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
			setProblem(getConvexErrorMessage(cause, "Couldn't ask for coverage. Try again."));
		}
	};

	return (
		<ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Ask for coverage"
			footer={<Button className="min-h-11 w-full" disabled={!chosen} onClick={() => void submit()}>Ask for coverage</Button>}>
			<fieldset className="grid gap-2">
				<legend className="mb-2 text-sm text-muted-foreground">Choose one shift in the next four weeks. Coworkers who are free can offer to take it, and an admin approves the swap.</legend>
				{work !== undefined && shifts.length === 0 && <p className="text-sm">No upcoming shifts to ask about.</p>}
				{shifts.map((shift) => {
					const value = `${shift.shiftId}|${shift.date}`;

					return (
						<label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-accent-soft">
							<input type="radio" name="coverage-shift" value={value} checked={choice === value} onChange={() => setChoice(value)} className="size-4 accent-primary" />
							<span className="text-sm font-medium">{when(shift.date, shift.startTime, shift.endTime)}</span>
						</label>
					);
				})}
			</fieldset>
			<div className="mt-4 grid gap-2">
				<Label htmlFor="coverage-note">Note for coworkers (optional)</Label>
				<Textarea id="coverage-note" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
			</div>
			{problem && <p role="alert" className="mt-3 text-sm text-destructive">{problem}</p>}
		</ResponsiveSheet>
	);
}

function OfferRow({ request }: { request: { _id: RequestId; date: string; startTime: string; endTime: string; requester: string; note?: string; offered: boolean } }) {
	const offer = useMutation(api.coverage.offerCoverage);
	const withdraw = useMutation(api.coverage.withdrawOffer);
	const [problem, setProblem] = useState("");

	const act = async () => {
		try {
			setProblem("");
			await (request.offered ? withdraw : offer)({ requestId: request._id });
		} catch (cause) {
			setProblem(getConvexErrorMessage(cause, "Couldn't save that. Try again."));
		}
	};

	return (
		<li className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
			<div className="min-w-0">
				<p className="font-semibold">{request.requester}</p>
				<p className="text-sm tabular-nums">{when(request.date, request.startTime, request.endTime)}</p>
				{request.note && <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">“{request.note}”</p>}
				{request.offered && <p className="mt-1 flex items-center gap-1 text-sm text-ok"><Check aria-hidden className="size-4" />You offered to cover this</p>}
				{problem && <p role="alert" className="mt-1 text-sm text-destructive">{problem}</p>}
			</div>
			<Button variant={request.offered ? "ghost" : "outline"} className="min-h-11" onClick={() => void act()}>
				{request.offered ? "Withdraw offer" : <><HandHelping aria-hidden />Offer to cover</>}
			</Button>
		</li>
	);
}

export function CoverageSection() {
	const coverage = useQuery(api.coverage.listForStudent);
	const cancel = useMutation(api.coverage.cancelCoverage);
	const [asking, setAsking] = useState(false);

	if (!coverage) return null;

	const quiet = coverage.mine.length === 0 && coverage.open.length === 0;

	return (
		<section aria-labelledby="coverage-heading" className="mb-6 space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 id="coverage-heading" className="text-lg font-semibold tracking-tight">Shift coverage</h2>
				<Button variant="outline" className="min-h-11" onClick={() => setAsking(true)}>Ask for coverage</Button>
			</div>
			{quiet && <p className="text-sm text-muted-foreground">Can&apos;t make a shift? Ask a coworker to cover it.</p>}
			{coverage.mine.length > 0 && (
				<div className="space-y-2">
					<h3 className="text-sm font-medium text-muted-foreground">Your requests</h3>
					<ul className="divide-y overflow-hidden rounded-xl border bg-surface">
						{coverage.mine.map((request) => (
							<li key={request._id} className="flex flex-wrap items-center justify-between gap-2 p-4">
								<div>
									<p className="font-semibold tabular-nums">{when(request.date, request.startTime, request.endTime)}</p>
									<p className={cn("text-sm", request.stale && "text-warn", request.status === "COVERED" && "text-ok", !request.stale && request.status === "OPEN" && "text-muted-foreground")}>
										{requestStatus(request)}
									</p>
								</div>
								{request.status === "OPEN" && (
									<Button variant="ghost" className="min-h-11" onClick={() => void cancel({ requestId: request._id })}>Withdraw</Button>
								)}
							</li>
						))}
					</ul>
				</div>
			)}
			{coverage.open.length > 0 && (
				<div className="space-y-2">
					<h3 className="text-sm font-medium text-muted-foreground">Shifts you could cover</h3>
					<ul className="divide-y overflow-hidden rounded-xl border bg-surface">
						{coverage.open.map((request) => <OfferRow key={request._id} request={request} />)}
					</ul>
				</div>
			)}
			<AskSheet open={asking} onOpenChange={setAsking} />
		</section>
	);
}
