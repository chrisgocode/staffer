"use client";

import { type FunctionReturnType } from "convex/server";
import { Ban, RotateCcw } from "lucide-react";
import { memo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { type api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { manageEventsUnavailableReason } from "@/lib/people-access";
import { isUserRole } from "@/lib/types";
import type { PendingAccessChange } from "./pending-access-change-dialog";

const STATE_LABELS = {
	ACTIVE: "Active",
	AWAITING_SIGN_IN: "Awaiting sign-in",
	REVOKED: "Revoked",
} as const;

const ROLE_LABELS = { ADMIN: "Administrator", STUDENT: "Student" } as const;

export type AccessGrant = FunctionReturnType<
	typeof api.access.listAccessGrants
>[number];

export type AccessGrantRowHandlers = {
	onPendingChange: (change: PendingAccessChange) => void;
	onEventManagerChange: (userId: Id<"users">, canManageEvents: boolean) => Promise<void>;
	onRestore: (email: string, role: "ADMIN" | "STUDENT") => Promise<void>;
};

export const AccessGrantRow = memo(function AccessGrantRow({
	isSavingEventAccess,
	isRestoring,
	onPendingChange,
	onEventManagerChange,
	onRestore,
	...grant
}: AccessGrant &
	AccessGrantRowHandlers & {
		isSavingEventAccess: boolean;
		isRestoring: boolean;
	}) {
	const [roleOptionsNeeded, setRoleOptionsNeeded] = useState(false);

	const statusLabel = STATE_LABELS[grant.state];

	const unavailableReason = manageEventsUnavailableReason(grant);

	return (
		<li className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_11rem_14rem_auto] lg:items-center">
			<div className="min-w-0">
				<p className="truncate font-medium">
					{grant.name || grant.email}
				</p>
				{grant.name && (
					<p className="truncate text-sm text-muted-foreground">
						{grant.email}
					</p>
				)}
				<p className="mt-1 text-xs text-muted-foreground">
					{statusLabel}
				</p>
			</div>
			<Select
				value={grant.role}
				disabled={grant.status === "REVOKED"}
				onOpenChange={() => setRoleOptionsNeeded(true)}
				onValueChange={(value) => {
					if (!isUserRole(value)) return;
					onPendingChange({
						type: "role",
						email: grant.email,
						role: value,
					});
				}}
			>
				<SelectTrigger
					className="w-full"
					aria-label={`Role for ${grant.email}`}
					onFocus={() => setRoleOptionsNeeded(true)}
				>
					<SelectValue>{ROLE_LABELS[grant.role]}</SelectValue>
				</SelectTrigger>
				{roleOptionsNeeded && (
					<SelectContent>
						<SelectItem value="STUDENT">{ROLE_LABELS.STUDENT}</SelectItem>
						<SelectItem value="ADMIN">{ROLE_LABELS.ADMIN}</SelectItem>
					</SelectContent>
				)}
			</Select>
			<div className="grid grid-cols-[auto_1fr] items-center gap-x-2 text-sm">
				<Checkbox
					id={`manage-events-${grant._id}`}
					aria-label={`Manage events for ${grant.name || grant.email}`}
					aria-describedby={unavailableReason ? `manage-events-reason-${grant._id}` : undefined}
					checked={grant.canManageEvents}
					disabled={unavailableReason !== null || isSavingEventAccess}
					onCheckedChange={(checked) =>
						grant.userId &&
						void onEventManagerChange(grant.userId, checked === true)
					}
				/>
				<label htmlFor={`manage-events-${grant._id}`}>
					Manage events
				</label>
				{unavailableReason && (
					<p id={`manage-events-reason-${grant._id}`} className="col-start-2 text-xs text-muted-foreground">
						{unavailableReason}
					</p>
				)}
			</div>
			{grant.status === "REVOKED" ? (
				<Button
					variant="outline"
					size="sm"
					disabled={isRestoring}
					onClick={() => void onRestore(grant.email, grant.role)}
				>
					<RotateCcw className="mr-2 h-4 w-4" />
					{isRestoring ? "Restoring…" : "Restore"}
				</Button>
			) : (
				<Button
					variant="ghost"
					size="sm"
					className="text-destructive hover:text-destructive"
					onClick={() =>
						onPendingChange({ type: "revoke", email: grant.email })
					}
				>
					<Ban className="mr-2 h-4 w-4" />
					Revoke
				</Button>
			)}
		</li>
	);
});
