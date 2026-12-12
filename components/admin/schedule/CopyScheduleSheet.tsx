"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { formatTimeRange } from "@/lib/date-utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

function shiftCount(count: number) {
	return count === 1 ? "1 shift" : `${count} shifts`;
}

export function CopyScheduleSheet({
	semester,
	semesters,
	replacedShifts,
	onClose,
}: {
	semester: string;
	semesters: string[];
	replacedShifts: number;
	onClose: () => void;
}) {
	const [from, setFrom] = useState("");
	const [isCopying, setIsCopying] = useState(false);
	const copy = useMutation(api.schedule.copy.copyFromSemester);

	const preview = useQuery(
		api.schedule.copy.previewCopyFromSemester,
		from ? { fromSemester: from, toSemester: semester } : "skip",
	);

	const kept = preview?.kept.length ?? 0;

	const confirm = async () => {
		setIsCopying(true);

		try {
			const result = await copy({ fromSemester: from, toSemester: semester });

			toast.success(`Copied ${shiftCount(result.copied)} from ${from}`, {
				description: result.skipped > 0 ? `Skipped ${shiftCount(result.skipped)}` : undefined,
			});
			onClose();
		} catch (cause) {
			toast.error(getConvexErrorMessage(cause, "Could not copy the schedule"));
			setIsCopying(false);
		}
	};

	return (
		<ResponsiveSheet
			open
			title="Copy a schedule"
			onOpenChange={(next) => {
				if (!next && !isCopying) onClose();
			}}
			footer={
				<div className="flex gap-3">
					<Button
						className="min-h-11 flex-1"
						disabled={kept === 0 || isCopying}
						onClick={() => void confirm()}
					>
						{isCopying ? "Copying…" : `Copy ${shiftCount(kept)}`}
					</Button>
					<Button variant="outline" className="min-h-11" onClick={onClose}>
						Cancel
					</Button>
				</div>
			}
		>
			<div className="space-y-5">
				<p className="text-sm text-muted-foreground">
					Start {semester} from another semester&apos;s published schedule. Shifts that no
					longer fit are left out.
				</p>
				<Select value={from} onValueChange={setFrom}>
					<SelectTrigger aria-label="Copy from" className="min-h-11 w-full">
						<SelectValue placeholder="Choose a semester" />
					</SelectTrigger>
					<SelectContent>
						{semesters
							.filter((item) => item !== semester)
							.map((item) => (
								<SelectItem key={item} value={item}>
									{item}
								</SelectItem>
							))}
					</SelectContent>
				</Select>
				{from && preview === undefined && (
					<p className="text-sm text-muted-foreground">Checking {from}…</p>
				)}
				{preview === null && (
					<p className="text-sm text-muted-foreground">
						{from} has no published schedule to copy.
					</p>
				)}
				{preview && (
					<div className="space-y-4">
						<p className="font-medium">{shiftCount(kept)} will be copied</p>
						{preview.skipped.length > 0 && (
							<section aria-labelledby="skipped-heading" className="space-y-2">
								<h3 id="skipped-heading" className="font-medium text-warn">
									{shiftCount(preview.skipped.length)} will be skipped
								</h3>
								<ul className="divide-y rounded-lg border">
									{preview.skipped.map((shift) => (
										<li
											key={`${shift.userId}-${shift.dayOfWeek}-${shift.startTime}`}
											className="px-3 py-2 text-sm"
										>
											<p className="font-medium">{shift.userName}</p>
											<p className="text-muted-foreground">
												{WEEKDAYS[shift.dayOfWeek]} ·{" "}
												{formatTimeRange(shift.startTime, shift.endTime)} · {shift.reason}
											</p>
										</li>
									))}
								</ul>
							</section>
						)}
						{replacedShifts > 0 && (
							<p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
								This replaces the {shiftCount(replacedShifts)} now in {semester}&apos;s
								schedule.
							</p>
						)}
					</div>
				)}
			</div>
		</ResponsiveSheet>
	);
}
