"use client";

import { type FunctionReturnType } from "convex/server";
import { Ban, RotateCcw } from "lucide-react";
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
import { isUserRole } from "@/lib/types";
import type { PendingAccessChange } from "./pending-access-change-dialog";

const STATE_LABELS = {
	ACTIVE: "Active",
	AWAITING_SIGN_IN: "Awaiting sign-in",
	REVOKED: "Revoked",
} as const;

export type AccessGrant = FunctionReturnType<
	typeof api.access.listAccessGrants
>[number];

export function AccessGrantRow({
	grant,
	requestInFlight,
	onPendingChange,
	onEventManagerChange,
	onRestore,
}: {
	grant: AccessGrant;
	requestInFlight: (key: string) => "eventManager" | "restore" | undefined;
	onPendingChange: (change: PendingAccessChange) => void;
	onEventManagerChange: (userId: Id<"users">, canManageEvents: boolean) => void;
	onRestore: (email: string, role: "ADMIN" | "STUDENT") => void;
}) {
	const statusLabel = STATE_LABELS[grant.state];

	const cannotManageEvents =
		grant.role !== "STUDENT" ||
		grant.status !== "ACTIVE" ||
		!grant.userId ||
		requestInFlight(grant.userId) === "eventManager";

	const isRestoring = requestInFlight(grant.email) === "restore";

	return (
		<div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_9rem_11rem_auto] lg:items-center">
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
				>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="STUDENT">Student</SelectItem>
					<SelectItem value="ADMIN">
						Administrator
					</SelectItem>
				</SelectContent>
			</Select>
			<div className="flex items-center gap-2 text-sm text-muted-foreground">
				<Checkbox
					id={`manage-events-${grant._id}`}
					aria-label={`Manage events for ${grant.name || grant.email}`}
					checked={grant.canManageEvents}
					disabled={cannotManageEvents}
					onCheckedChange={(checked) =>
						grant.userId &&
						onEventManagerChange(grant.userId, checked === true)
					}
				/>
				<label htmlFor={`manage-events-${grant._id}`}>
					Manage events
				</label>
			</div>
			{grant.status === "REVOKED" ? (
				<Button
					variant="outline"
					size="sm"
					disabled={isRestoring}
					onClick={() => onRestore(grant.email, grant.role)}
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
		</div>
	);
}
