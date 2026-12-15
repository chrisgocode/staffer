"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { format, parseISO } from "date-fns";
import { useState } from "react";
import { CoverageNote } from "@/components/student/coverage-section";
import type { ReadOnlyShift } from "@/components/student/read-only-schedule-calendar";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { api } from "@/convex/_generated/api";
import { useNewYorkMinute } from "@/hooks/use-today-in-new-york";
import { requestStatus, requestTone } from "@/lib/coverage-requests";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { formatTimeRange } from "@/lib/date-utils";
import { cn } from "@/lib/utils";

export type OpenedShift = { shift: ReadOnlyShift; date: string };

type Coverage = FunctionReturnType<typeof api.coverage.listForStudent>;

type Ask = { asking: boolean; note: string; setAsking: (asking: boolean) => void; setProblem: (problem: string) => void };

const STATUS_TONES = {
	open: "bg-warn-soft text-warn",
	covered: "bg-ok-soft text-ok",
	changed: "bg-muted",
};

function ShiftActions({ opened, mine, open, canAsk, ask }: { opened: OpenedShift; mine?: Coverage["mine"][number]; open?: Coverage["open"][number]; canAsk: boolean; ask: Ask }) {
	const requestCoverage = useMutation(api.coverage.requestCoverage);
	const cancel = useMutation(api.coverage.cancelCoverage);
	const offer = useMutation(api.coverage.offerCoverage);
	const withdraw = useMutation(api.coverage.withdrawOffer);

	const run = async (action: () => Promise<string | null>) => {
		try {
			ask.setProblem("");
			await action();
			ask.setAsking(false);
		} catch (cause) {
			ask.setProblem(getConvexErrorMessage(cause, "Couldn't save that. Try again."));
		}
	};

	if (mine?.status === "OPEN")
		return <Button variant="outline" className="min-h-11 w-full" onClick={() => void run(() => cancel({ requestId: mine._id }))}>Withdraw request</Button>;

	if (open)
		return (
			<Button variant={open.offered ? "outline" : "default"} className="min-h-11 w-full" onClick={() => void run(() => (open.offered ? withdraw : offer)({ requestId: open._id }))}>
				{open.offered ? "Withdraw offer" : "Offer to cover"}
			</Button>
		);

	if (!canAsk) return null;

	if (!ask.asking) return <Button variant="outline" className="min-h-11 w-full" onClick={() => ask.setAsking(true)}>Ask for coverage</Button>;

	return (
		<Button className="min-h-11 w-full" onClick={() => void run(() => requestCoverage({ shiftId: opened.shift._id, date: opened.date, note: ask.note }))}>
			Send request
		</Button>
	);
}

function ShiftStatus({ mine, open }: { mine?: Coverage["mine"][number]; open?: Coverage["open"][number] }) {
	if (mine) return <p className={cn("mt-4 rounded-lg p-3 text-sm font-medium", STATUS_TONES[requestTone(mine)])}>{requestStatus(mine)}</p>;

	if (!open) return null;

	return (
		<div className="mt-4 rounded-lg bg-warn-soft p-3 text-sm">
			<p className="font-semibold text-warn">{open.requester} needs cover</p>
			{open.note && <p className="mt-1">“{open.note}”</p>}
			{open.offered && <p className="mt-1 font-medium text-primary">You offered. An admin will confirm.</p>}
		</div>
	);
}

export function ShiftSheet({ opened, onClose }: { opened: OpenedShift; onClose: () => void }) {
	const { shift, date } = opened;
	const coverage = useQuery(api.coverage.listForStudent);
	const now = useNewYorkMinute();
	const [asking, setAsking] = useState(false);
	const [note, setNote] = useState("");
	const [problem, setProblem] = useState("");
	const matches = (request: { shiftId: string; date: string }) => request.shiftId === shift._id && request.date === date;
	const mine = coverage?.mine.find(matches);
	const open = coverage?.open.find(matches);
	const canAsk = shift.isCurrentUser && coverage !== undefined && !mine && `${date}T${shift.startTime}` > now;
	const actions = <ShiftActions opened={opened} mine={mine} open={open} canAsk={canAsk} ask={{ asking, note, setAsking, setProblem }} />;
	const hasActions = mine?.status === "OPEN" || open !== undefined || canAsk;

	return (
		<ResponsiveSheet open onOpenChange={(next) => !next && onClose()} title={shift.isCurrentUser ? "Your shift" : shift.userName} footer={hasActions && actions}>
			<p className="text-lg font-semibold">{format(parseISO(date), "EEEE, MMMM d")}</p>
			<p className="text-muted-foreground tabular-nums">{formatTimeRange(shift.startTime, shift.endTime)}</p>
			<p className="text-muted-foreground">Newbury Center</p>
			<ShiftStatus mine={mine} open={open} />
			{asking && canAsk && <div className="mt-5"><CoverageNote note={note} onChange={setNote} /></div>}
			{problem && <p role="alert" className="mt-3 text-sm text-destructive">{problem}</p>}
		</ResponsiveSheet>
	);
}
