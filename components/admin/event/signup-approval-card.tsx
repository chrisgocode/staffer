"use client";

import { Check, Clock, Mail, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StatusChip } from "@/components/status-chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Id } from "@/convex/_generated/dataModel";
import { formatTimeRange } from "@/lib/date-utils";
import { getInitialsFromName } from "@/lib/name-util";
import { signupActions } from "@/lib/signup-removal";
import type { EventSignup } from "@/lib/types";

interface SignupApprovalCardProps {
	signup: EventSignup;
	guidance?: string;
	onApprove: (signupId: Id<"signups">) => void;
	onRemove: (signup: EventSignup) => void;
	eventStartTime: string;
	eventEndTime: string;
}

export function SignupApprovalCard({
	signup,
	guidance,
	onApprove,
	onRemove,
	eventStartTime,
	eventEndTime,
}: SignupApprovalCardProps) {
	const { timeslots } = signup;

	return (
		<Card>
			<CardContent className="p-4">
				<div className="flex items-start gap-4">
					<Avatar className="h-12 w-12">
						{signup.studentImageUrl ? (
							<AvatarImage src={signup.studentImageUrl} />
						) : (
							<AvatarFallback>
								{getInitialsFromName(signup.studentName)}
							</AvatarFallback>
						)}
					</Avatar>
					<div className="flex-1 min-w-0">
						<div className="mb-2 flex flex-col items-start gap-2">
							<div className="min-w-0 max-w-full">
								<h3 className="font-semibold text-base">
									{signup.studentName}
								</h3>
								<div className="flex items-center gap-1.5 text-sm text-muted-foreground">
									<Mail className="h-3.5 w-3.5 shrink-0" />
									<span className="truncate">{signup.studentEmail}</span>
								</div>
							</div>
							<StatusChip status={signup.status} />
							{guidance && <p className="text-sm font-medium">{guidance}</p>}
						</div>
						{timeslots.length > 0 ? (
							<div className="space-y-1 mb-3">
								{timeslots.map((slot, index) => (
									<div
										key={`${slot.startTime}-${slot.endTime}`}
										className="flex items-center gap-1.5 text-sm"
									>
										<Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
										<span className="text-muted-foreground">
											{timeslots.length > 1 ? `Timeslot ${index + 1}: ` : ""}
											{formatTimeRange(slot.startTime, slot.endTime)}
										</span>
									</div>
								))}
							</div>
						) : (
							<div className="flex items-center gap-1.5 text-sm mb-3">
								<Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
								<span className="text-muted-foreground">
									Full event: {formatTimeRange(eventStartTime, eventEndTime)}
								</span>
							</div>
						)}
						<div className="flex flex-wrap gap-2">
							{signupActions(signup.status).map((action) => (
								<Button
									key={action.kind}
									size="sm"
									variant={action.kind === "approve" ? "default" : "destructive"}
									onClick={() =>
										action.kind === "approve"
											? onApprove(signup._id)
											: onRemove(signup)
									}
									className="flex-1"
								>
									{action.kind === "approve" ? (
										<Check className="h-4 w-4 mr-1" />
									) : (
										<X className="h-4 w-4 mr-1" />
									)}
									{action.label}
								</Button>
							))}
						</div>
					</div>
				</div>
			</CardContent>
		</Card>
	);
}
