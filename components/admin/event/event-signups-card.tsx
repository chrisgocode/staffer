import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { SignupApprovalCard } from "@/components/admin/event/signup-approval-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Id } from "@/convex/_generated/dataModel";
import { approveFitting, conflictNote, fittingSignups } from "@/lib/approval-queue";
import type { EventSignup } from "@/lib/types";

interface EventSignupsCardProps {
	signups: EventSignup[];
	eventDate: string;
	eventStartTime: string;
	eventEndTime: string;
	openSpots: number;
	onApprove: (signupId: Id<"signups">) => void;
	onApproveFitting: (signupIds: Array<Id<"signups">>) => void;
	onRemove: (signup: EventSignup) => void;
}

export function EventSignupsCard({
	signups,
	eventDate,
	eventStartTime,
	eventEndTime,
	openSpots,
	onApprove,
	onApproveFitting,
	onRemove,
}: EventSignupsCardProps) {
	const pendingSignups = signups.filter((s) => s.status === "PENDING");

	const guidance = useQuery(api.approvals.listPendingSignups, pendingSignups.length ? { date: eventDate } : "skip");
	const pendingIds = new Set(pendingSignups.map((signup) => signup._id));
	const rows = guidance?.filter((row) => pendingIds.has(row.signupId)) ?? [];
	const fitting = fittingSignups(rows, openSpots);

	const notes = new Map(rows.map((row) => [
		row.signupId,
		conflictNote(row) ?? (row.scheduleKnown ? "No conflicts found" : "Class schedule unavailable"),
	]));

	const approveFittingButton = approveFitting(fitting);
	const scheduledSignups = signups.filter((s) => s.status === "SCHEDULED");

	return (
		<Card>
			<CardHeader>
				<CardTitle>Student Signups</CardTitle>
			</CardHeader>
			<CardContent>
				<Tabs defaultValue="pending">
					<TabsList className="grid w-full grid-cols-2">
						<TabsTrigger value="pending">
							Pending
							{pendingSignups.length > 0 && (
								<Badge variant="secondary" className="ml-2">
									{pendingSignups.length}
								</Badge>
							)}
						</TabsTrigger>
						<TabsTrigger value="scheduled">
							Scheduled
							{scheduledSignups.length > 0 && (
								<Badge variant="secondary" className="ml-2">
									{scheduledSignups.length}
								</Badge>
							)}
						</TabsTrigger>
					</TabsList>
					<TabsContent value="pending" className="space-y-3 mt-4">
						{approveFittingButton && (
							<Button
								className="min-h-11 w-full"
								onClick={() => onApproveFitting(fitting)}
							>
								{approveFittingButton.label}
							</Button>
						)}
						{pendingSignups.length === 0 ? (
							<p className="text-sm text-muted-foreground text-center py-8">
								No pending signups
							</p>
						) : (
							pendingSignups.map((signup) => (
								<SignupApprovalCard
									guidance={notes.get(signup._id)}
									key={signup._id}
									signup={signup}
									onApprove={onApprove}
									onRemove={onRemove}
									eventStartTime={eventStartTime}
									eventEndTime={eventEndTime}
								/>
							))
						)}
					</TabsContent>
					<TabsContent value="scheduled" className="space-y-3 mt-4">
						{scheduledSignups.length === 0 ? (
							<p className="text-sm text-muted-foreground text-center py-8">
								No scheduled students
							</p>
						) : (
							scheduledSignups.map((signup) => (
								<SignupApprovalCard
									key={signup._id}
									signup={signup}
									onApprove={onApprove}
									onRemove={onRemove}
									eventStartTime={eventStartTime}
									eventEndTime={eventEndTime}
								/>
							))
						)}
					</TabsContent>
				</Tabs>
			</CardContent>
		</Card>
	);
}
