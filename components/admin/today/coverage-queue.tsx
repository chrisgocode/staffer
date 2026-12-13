"use client";

import { useMutation, useQuery } from "convex/react";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CoverageTicket } from "@/components/coverage-ticket";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { formatTimeRange } from "@/lib/date-utils";

type Request = {
	_id: Id<"coverageRequests">;
	date: string;
	startTime: string;
	endTime: string;
	requester: string;
	note?: string;
	stale: boolean;
	offers: { volunteerId: Id<"users">; name: string; free: boolean }[];
};

function RequestCard({ request }: { request: Request }) {
	const approve = useMutation(api.coverage.approveCoverage);
	const [problem, setProblem] = useState("");

	const choose = async (offer: Request["offers"][number]) => {
		try {
			setProblem("");
			await approve({ requestId: request._id, volunteerId: offer.volunteerId });
			toast.success(`${offer.name} is covering ${request.requester}`);
		} catch (cause) {
			setProblem(getConvexErrorMessage(cause, "Couldn't approve that. Try again."));
		}
	};

	return (
		<li>
			<CoverageTicket date={request.date} tone={request.stale ? "changed" : "open"}>
				<p className="font-semibold">{request.requester} needs cover</p>
				<p className="text-sm tabular-nums">{formatTimeRange(request.startTime, request.endTime)}</p>
				{request.note && <p className="text-sm text-muted-foreground">“{request.note}”</p>}
				{request.stale && (
					<p className="flex items-start gap-2 text-sm font-medium text-warn">
						<TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
						The shift changed after this was asked. {request.requester} needs to ask again.
					</p>
				)}
				<div className="mt-2 border-t pt-2">
					{request.offers.length === 0 ? (
						<p className="py-2 text-sm text-muted-foreground">No volunteers yet.</p>
					) : (
						<ul aria-label="Volunteers" className="divide-y">
							{request.offers.map((offer) => (
								<li key={offer.volunteerId} className="flex items-center justify-between gap-3 py-2">
									<div className="min-w-0">
										<p className="truncate text-sm font-medium">{offer.name}</p>
										<p className={offer.free ? "text-xs text-ok" : "text-xs text-danger"}>
											{offer.free ? "Free at that time" : "Not free anymore"}
										</p>
									</div>
									<Button size="sm" className="min-h-11" disabled={!offer.free || request.stale} onClick={() => void choose(offer)}>
										Approve
									</Button>
								</li>
							))}
						</ul>
					)}
				</div>
				{problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
			</CoverageTicket>
		</li>
	);
}

export function CoverageQueue() {
	const requests = useQuery(api.coverage.listForAdmin);

	if (requests === undefined || requests.length === 0) return null;

	return (
		<section id="coverage" aria-labelledby="coverage-heading" className="mt-6 space-y-3 scroll-mt-20">
			<h2 id="coverage-heading" className="text-lg font-semibold tracking-tight">Coverage requests</h2>
			<ul className="grid gap-3 md:grid-cols-2">
				{requests.map((request) => <RequestCard key={request._id} request={request} />)}
			</ul>
		</section>
	);
}
