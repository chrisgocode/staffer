"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { format, parseISO } from "date-fns";
import { useState, type ReactNode } from "react";
import { CoverageTicket } from "@/components/coverage-ticket";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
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
		<CoverageTicket date={request.date} tone={request.offered ? "offered" : "open"}>
			<p className="font-semibold tabular-nums">{formatTimeRange(request.startTime, request.endTime)}</p>
			<p className="text-sm">{request.requester}</p>
			{request.note && <p className="line-clamp-2 text-sm text-muted-foreground">“{request.note}”</p>}
			{request.offered && <p className="text-sm font-medium text-primary">You offered. An admin will confirm.</p>}
			{problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
			<Button size="sm" variant={request.offered ? "ghost" : "outline"} className="mt-auto min-h-11 self-start" onClick={() => void act()}>
				{request.offered ? "Withdraw offer" : "Offer to cover"}
			</Button>
		</CoverageTicket>
	);
}

function MineTicket({ request }: { request: Coverage["mine"][number] }) {
	const cancel = useMutation(api.coverage.cancelCoverage);
	const tone = requestTone(request);

	return (
		<CoverageTicket date={request.date} tone={tone}>
			<p className="font-semibold tabular-nums">{formatTimeRange(request.startTime, request.endTime)}</p>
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

function Rail({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="space-y-2">
			<h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
			<ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3">
				{children}
			</ul>
		</div>
	);
}

export function CoverageSection() {
	const coverage = useQuery(api.coverage.listForStudent);
	const [asking, setAsking] = useState(false);

	if (!coverage) return null;

	const ask = (
		<Button variant="outline" className="min-h-11 shrink-0" onClick={() => setAsking(true)}>Ask for coverage</Button>
	);

	const sheet = <AskSheet open={asking} onOpenChange={setAsking} mine={coverage.mine} />;

	if (coverage.mine.length === 0 && coverage.open.length === 0)
		return (
			<section aria-label="Shift coverage" className="mb-4 flex items-center justify-between gap-3">
				<p className="text-sm text-muted-foreground">Can&apos;t make a shift?</p>
				{ask}
				{sheet}
			</section>
		);

	return (
		<section aria-labelledby="coverage-heading" className="mb-6 space-y-4">
			<div className="flex items-center justify-between gap-3">
				<h2 id="coverage-heading" className="text-lg font-semibold tracking-tight">Shift coverage</h2>
				{ask}
			</div>
			{coverage.open.length > 0 && (
				<Rail title="Up for grabs">
					{coverage.open.map((request) => (
						<li key={request._id} className="w-[85%] max-w-sm shrink-0 snap-start only:w-full only:max-w-none md:w-auto md:max-w-none">
							<OfferTicket request={request} />
						</li>
					))}
				</Rail>
			)}
			{coverage.mine.length > 0 && (
				<Rail title="Your requests">
					{coverage.mine.map((request) => (
						<li key={request._id} className="w-[85%] max-w-sm shrink-0 snap-start only:w-full only:max-w-none md:w-auto md:max-w-none">
							<MineTicket request={request} />
						</li>
					))}
				</Rail>
			)}
			{sheet}
		</section>
	);
}
