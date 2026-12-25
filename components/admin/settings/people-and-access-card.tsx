"use client";

import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery } from "convex/react";
import { Ban, Search, UserPlus } from "lucide-react";
import { memo, useCallback, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { undoLabel } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useInFlight } from "@/hooks/use-in-flight";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { type AccessGrant, AccessGrantRow, type AccessGrantRowHandlers } from "./access-grant-row";
import { AddPeopleSheet } from "./add-people-sheet";
import { createAccessGrantSearch } from "./access-grant-search";
import {
	type PendingAccessChange,
	PendingAccessChangeDialog,
} from "./pending-access-change-dialog";

export function PeopleAndAccessCard() {
	const grants = useQuery(api.access.listAccessGrants, {});

	const grantAccess = useMutation(api.access.grantAccess);
	const revokeAccess = useMutation(api.access.revokeAccess);

	const saveCanManageEvents = useMutation(api.access.setCanManageEvents);

	const setCanManageEvents = useMemo(
		() =>
			saveCanManageEvents.withOptimisticUpdate((localStore, args) => {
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
			}),
		[saveCanManageEvents],
	);

	const [accessQuery, setAccessQuery] = useState("");
	const [showRevokedUsers, setShowRevokedUsers] = useState(false);
	const [isAdding, setIsAdding] = useState(false);

	const [pendingChange, setPendingChange] = useState<PendingAccessChange | null>(null);

	const { rows: inFlightRows, begin, end } = useInFlight<"eventManager" | "restore">();

	const revokedCount = grants?.filter((grant) => grant.status === "REVOKED").length ?? 0;

	const visibleGrants = useMemo(
		() => (grants ?? []).filter((grant) => showRevokedUsers || grant.status !== "REVOKED"),
		[grants, showRevokedUsers],
	);

	const accessGrantSearch = useMemo(() => createAccessGrantSearch(visibleGrants), [visibleGrants]);

	const matchingGrants = useMemo(() => {
		const query = accessQuery.trim();

		return query ? accessGrantSearch.search(query).map(({ item }) => item) : visibleGrants;
	}, [accessGrantSearch, accessQuery, visibleGrants]);

	const handleRoleChange = useCallback(
		async (
			emailAddress: string,
			nextRole: "ADMIN" | "STUDENT",
			fallbackError = "Could not update role",
		) => {
			try {
				await grantAccess({ email: emailAddress, role: nextRole });
			} catch (error) {
				console.error(error);
				toast.error(getConvexErrorMessage(error, fallbackError));
			}
		},
		[grantAccess],
	);

	const handleRestore = useCallback(
		async (emailAddress: string, role: "ADMIN" | "STUDENT") => {
			if (!begin(emailAddress, "restore")) return;

			try {
				await handleRoleChange(emailAddress, role, "Could not restore access");
			} finally {
				end(emailAddress);
			}
		},
		[begin, end, handleRoleChange],
	);

	const handleRevoke = async (emailAddress: string) => {
		const role = grants?.find((grant) => grant.email === emailAddress)?.role;

		try {
			await revokeAccess({ email: emailAddress });
			toast.success("Access revoked", {
				description: emailAddress,
				action: role && {
					label: undoLabel,
					onClick: () => void handleRestore(emailAddress, role),
				},
			});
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

	const handleEventManagerChange = useCallback(
		async (userId: Id<"users">, canManageEvents: boolean) => {
			if (!begin(userId, "eventManager")) return;

			try {
				await setCanManageEvents({ userId, canManageEvents });
			} catch (error) {
				console.error(error);
				toast.error("Could not update event access");
			} finally {
				end(userId);
			}
		},
		[begin, end, setCanManageEvents],
	);

	return (
		<div className="space-y-6">
			<PeopleHeader onAdd={grants && (() => setIsAdding(true))} />

			{grants === undefined ? (
				<GrantGroupsSkeleton />
			) : (
				<>
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
						<div className="relative min-w-0 flex-1">
							<Label htmlFor="access-search" className="sr-only">
								Search people by name or email
							</Label>
							<Search
								aria-hidden="true"
								className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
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
							className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm text-muted-foreground"
						>
							<Checkbox
								id="show-revoked-users"
								checked={showRevokedUsers}
								onCheckedChange={(checked) => setShowRevokedUsers(checked === true)}
							/>
							Show revoked ({revokedCount})
						</label>
					</div>

					{matchingGrants.length === 0 ? (
						<div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
							{accessQuery.trim()
								? `No people match “${accessQuery.trim()}”.`
								: "No one has access yet. Add people to get started."}
						</div>
					) : (
						<GrantGroups
							grants={matchingGrants}
							inFlightRows={inFlightRows}
							onPendingChange={setPendingChange}
							onEventManagerChange={handleEventManagerChange}
							onRestore={handleRestore}
						/>
					)}
				</>
			)}

			<AddPeopleSheet open={isAdding} onOpenChange={setIsAdding} />
			<PendingAccessChangeDialog
				pendingChange={pendingChange}
				onDismiss={() => setPendingChange(null)}
				onConfirm={() => void confirmPendingChange()}
			/>
		</div>
	);
}

type GrantListProps = {
	grants: AccessGrant[];
	inFlightRows: ReadonlyMap<string, "eventManager" | "restore">;
} & AccessGrantRowHandlers;

const GrantGroups = memo(function GrantGroups({ grants, ...listProps }: GrantListProps) {
	return (
		<>
			<GrantGroup
				title="Administrators"
				grants={grants.filter((grant) => grant.role === "ADMIN")}
				{...listProps}
			/>
			<GrantGroup
				title="Students"
				grants={grants.filter((grant) => grant.role === "STUDENT")}
				{...listProps}
			/>
		</>
	);
});

function GrantGroup({
	title,
	grants,
	inFlightRows,
	...rowHandlers
}: { title: string } & GrantListProps) {
	const headingId = useId();

	if (grants.length === 0) return null;

	return (
		<section aria-labelledby={headingId} className="space-y-2">
			<h2
				id={headingId}
				className="px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground"
			>
				{title} · {grants.length}
			</h2>
			<ul aria-label={title} className="divide-y rounded-xl border bg-surface">
				{grants.map((grant) => (
					<AccessGrantRow
						key={grant._id}
						{...grant}
						isSavingEventAccess={
							grant.userId !== undefined && inFlightRows.get(grant.userId) === "eventManager"
						}
						isRestoring={inFlightRows.get(grant.email) === "restore"}
						{...rowHandlers}
					/>
				))}
			</ul>
		</section>
	);
}

function PeopleHeader({ onAdd }: { onAdd?: () => void }) {
	return (
		<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
			<p className="text-sm text-muted-foreground">
				Approve an email before the person signs in. Revoking access takes effect immediately.
			</p>
			<Button className="shrink-0" disabled={!onAdd} onClick={onAdd}>
				<UserPlus aria-hidden />
				Add people
			</Button>
		</div>
	);
}

export function PeopleSkeleton() {
	return (
		<div className="space-y-6">
			<PeopleHeader />
			<GrantGroupsSkeleton />
		</div>
	);
}

function GrantGroupsSkeleton() {
	return (
		<LoadingRegion className="space-y-6">
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
				<div className="relative min-w-0 flex-1">
					<Search
						aria-hidden="true"
						className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
					/>
					<Input type="search" placeholder="Search by name or email…" className="pl-9" />
				</div>
				<div className="flex min-h-11 shrink-0 items-center gap-2 text-sm text-muted-foreground">
					<Checkbox />
					Show revoked
					<Skeleton className="h-5 w-6" />
				</div>
			</div>
			{["Administrators", "Students"].map((group) => (
				<section key={group} className="space-y-2">
					<h2 className="px-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{group}</h2>
					<ul className="divide-y rounded-xl border bg-surface">
						<li className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_11rem_14rem_auto] lg:items-center">
							<div>
								<Skeleton className="h-6 w-32" />
								<Skeleton className="h-5 w-4/5" />
								<Skeleton className="mt-1 h-4 w-20" />
							</div>
							<Select>
								<SelectTrigger className="w-full">
									<SelectValue />
								</SelectTrigger>
							</Select>
							<div className="grid grid-cols-[auto_1fr] items-center gap-x-2 text-sm">
								<Checkbox />
								Manage events
								{group === "Administrators" && (
									<p className="col-start-2 text-xs text-muted-foreground">Administrators already manage events</p>
								)}
							</div>
							<Button size="sm" variant="ghost" className="text-destructive">
								<Ban className="mr-2 h-4 w-4" />
								Revoke
							</Button>
						</li>
					</ul>
				</section>
			))}
		</LoadingRegion>
	);
}
