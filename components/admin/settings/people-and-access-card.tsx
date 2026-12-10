"use client";

import { useMutation, useQuery } from "convex/react";
import { Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useInFlight } from "@/hooks/use-in-flight";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { AccessGrantRow } from "./access-grant-row";
import { createAccessGrantSearch } from "./access-grant-search";
import { GrantAccessDialog } from "./grant-access-dialog";
import {
	type PendingAccessChange,
	PendingAccessChangeDialog,
} from "./pending-access-change-dialog";

export function PeopleAndAccessCard() {
	const grants = useQuery(api.access.listAccessGrants, {});

	const grantAccess = useMutation(api.access.grantAccess);
	const revokeAccess = useMutation(api.access.revokeAccess);

	const setCanManageEvents = useMutation(
		api.access.setCanManageEvents,
	).withOptimisticUpdate((localStore, args) => {
		const current = localStore.getQuery(api.access.listAccessGrants, {});

		if (!current) return;
		localStore.setQuery(
			api.access.listAccessGrants,
			{},
			current.map((grant) =>
				grant.userId === args.userId
					? { ...grant, canManageEvents: args.canManageEvents }
					: grant,
			),
		);
	});

	const [accessQuery, setAccessQuery] = useState("");
	const [showRevokedUsers, setShowRevokedUsers] = useState(false);

	const [pendingChange, setPendingChange] =
		useState<PendingAccessChange | null>(null);

	const inFlight = useInFlight<"eventManager" | "restore">();

	const revokedCount =
		grants?.filter((grant) => grant.status === "REVOKED").length ?? 0;

	const visibleGrants = useMemo(
		() =>
			(grants ?? []).filter(
				(grant) => showRevokedUsers || grant.status !== "REVOKED",
			),
		[grants, showRevokedUsers],
	);

	const accessGrantSearch = useMemo(
		() => createAccessGrantSearch(visibleGrants),
		[visibleGrants],
	);

	const matchingGrants = useMemo(() => {
		const query = accessQuery.trim();

		return query
			? accessGrantSearch.search(query).map(({ item }) => item)
			: visibleGrants;
	}, [accessGrantSearch, accessQuery, visibleGrants]);

	const handleRoleChange = async (
		emailAddress: string,
		nextRole: "ADMIN" | "STUDENT",
		successMessage = "Role updated",
		fallbackError = "Could not update role",
	) => {
		try {
			await grantAccess({ email: emailAddress, role: nextRole });
			toast.success(successMessage);
		} catch (error) {
			console.error(error);
			toast.error(getConvexErrorMessage(error, fallbackError));
		}
	};

	const handleRestore = async (
		emailAddress: string,
		role: "ADMIN" | "STUDENT",
	) => {
		if (!inFlight.begin(emailAddress, "restore")) return;

		try {
			await handleRoleChange(
				emailAddress,
				role,
				"Access restored",
				"Could not restore access",
			);
		} finally {
			inFlight.end(emailAddress);
		}
	};

	const handleRevoke = async (emailAddress: string) => {
		try {
			await revokeAccess({ email: emailAddress });
			toast.success("Access revoked");
		} catch (error) {
			console.error(error);
			toast.error(getConvexErrorMessage(error, "Could not revoke access"));
		}
	};

	const confirmPendingChange = async () => {
		const action = pendingChange;
		setPendingChange(null);

		if (!action) return;

		if (action.type === "role") {
			await handleRoleChange(action.email, action.role);
		} else {
			await handleRevoke(action.email);
		}
	};

	const handleEventManagerChange = async (
		userId: Id<"users">,
		canManageEvents: boolean,
	) => {
		if (!inFlight.begin(userId, "eventManager")) return;

		try {
			await setCanManageEvents({ userId, canManageEvents });
			toast.success(
				canManageEvents ? "Event access granted" : "Event access removed",
			);
		} catch (error) {
			console.error(error);
			toast.error("Could not update event access");
		} finally {
			inFlight.end(userId);
		}
	};

	return (
		<>
			<Card>
				<CardHeader>
					<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
						<div className="space-y-1.5">
							<CardTitle className="flex items-center gap-2">
								<ShieldCheck className="h-5 w-5" />
								People &amp; Access
							</CardTitle>
							<p className="text-sm text-muted-foreground">
								Approve an email before the person signs in. Revoking access
								takes effect immediately.
							</p>
						</div>
						<GrantAccessDialog disabled={grants === undefined} />
					</div>
				</CardHeader>
				<CardContent className="space-y-6">
					{grants === undefined && (
						<div className="flex justify-center py-8">
							<Spinner />
						</div>
					)}
					{grants !== undefined && grants.length > 0 && (
						<div className="space-y-3">
							<div className="flex items-center gap-3">
								<div className="relative min-w-0 flex-1">
									<Label htmlFor="access-search" className="sr-only">
										Search users by name or email
									</Label>
									<Search
										aria-hidden="true"
										className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
									/>
									<Input
										id="access-search"
										type="search"
										placeholder="Search by name or email…"
										value={accessQuery}
										onChange={(event) => setAccessQuery(event.target.value)}
										className="pl-9"
									/>
								</div>
								<label
									htmlFor="show-revoked-users"
									className="flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm text-muted-foreground"
								>
									<Checkbox
										id="show-revoked-users"
										checked={showRevokedUsers}
										onCheckedChange={(checked) =>
											setShowRevokedUsers(checked === true)
										}
									/>
									Show revoked users ({revokedCount})
								</label>
							</div>
							{matchingGrants.length === 0 ? (
								<div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
									{accessQuery.trim()
										? `No users match “${accessQuery.trim()}”.`
										: "No users to display."}
								</div>
							) : (
								<section
									className="h-128 divide-y overflow-y-scroll overscroll-contain rounded-lg border"
									aria-label="People with access"
									tabIndex={0}
								>
									{matchingGrants.map((grant) => (
										<AccessGrantRow
											key={grant._id}
											grant={grant}
											requestInFlight={(key) => inFlight.rows.get(key)}
											onPendingChange={setPendingChange}
											onEventManagerChange={(userId, canManageEvents) =>
												void handleEventManagerChange(userId, canManageEvents)
											}
											onRestore={(email, role) => void handleRestore(email, role)}
										/>
									))}
								</section>
							)}
						</div>
					)}
				</CardContent>
			</Card>
			<PendingAccessChangeDialog
				pendingChange={pendingChange}
				onDismiss={() => setPendingChange(null)}
				onConfirm={() => void confirmPendingChange()}
			/>
		</>
	);
}
