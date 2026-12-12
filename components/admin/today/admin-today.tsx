"use client";

import { TodaySkeleton } from "@/components/loading-states";
import { useMutation, useQuery } from "convex/react";
import { format } from "date-fns";
import { CheckCircle2, Inbox, TriangleAlert } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useReducer } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
	type ApprovalQueueState,
	type QueueAction,
	type QueueRowView,
	act,
	bulkApprovalSummary,
	initialApprovalQueue,
	pendingCount,
	queueGroups,
	restore,
} from "@/lib/approval-queue";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { formatTimeRange, parseLocalDate } from "@/lib/date-utils";

const SWIPE_TO_REJECT_PX = 120;

const UNDO_WINDOW_MS = 5000;

const TOAST_STYLE = {
	position: "top-center",
	duration: UNDO_WINDOW_MS,
	style: {
		background: "var(--surface)",
		color: "var(--fg)",
		borderColor: "var(--line)",
	},
	actionButtonStyle: { minHeight: 44, minWidth: 44 },
} as const;

type QueueEvent =
	| { type: "acted"; signupId: string; action: QueueAction }
	| { type: "restored"; signupId: string };

function reduceQueue(state: ApprovalQueueState, event: QueueEvent) {
	return event.type === "acted"
		? act(state, event.signupId, event.action)
		: restore(state, event.signupId);
}

function Tile({ label, value }: { label: string; value: number }) {
	return (
		<div className="flex flex-col-reverse justify-end rounded-xl border bg-surface p-3 sm:p-4">
			<dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
			<dd className="text-2xl font-semibold tabular-nums">{value}</dd>
		</div>
	);
}

function QueueRowItem({
	row,
	onAction,
}: {
	row: QueueRowView;
	onAction: (action: QueueAction) => void;
}) {
	const reduceMotion = useReducedMotion();
	const offset = useMotionValue(0);
	const swipeCue = useTransform(offset, [-SWIPE_TO_REJECT_PX, 0], [1, 0]);

	return (
		<li className="relative overflow-hidden">
			<motion.div
				aria-hidden
				style={{ opacity: swipeCue }}
				className="absolute inset-0 flex items-center justify-end bg-danger px-4 text-sm font-semibold text-on-accent"
			>
				Reject
			</motion.div>
			<motion.div
				style={{ x: offset }}
				drag={reduceMotion ? false : "x"}
				dragConstraints={{ left: 0, right: 0 }}
				dragElastic={{ left: 0.6, right: 0 }}
				onDragEnd={(_, info) => {
					if (info.offset.x < -SWIPE_TO_REJECT_PX) onAction("reject");
				}}
				className="relative flex flex-col gap-3 bg-surface p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4"
			>
				<div className="min-w-0 space-y-1">
					<div className="flex flex-wrap items-baseline justify-between gap-x-3 sm:justify-start">
						<h4 className="font-semibold [overflow-wrap:anywhere]">{row.studentName}</h4>
						<p className="text-sm tabular-nums text-muted-foreground">{row.slots}</p>
					</div>
					<p className="text-sm font-medium tabular-nums">{row.consequence}</p>
					{row.conflict && (
						<p className="flex items-center gap-1 text-sm text-danger">
							<TriangleAlert size={14} aria-hidden />
							{row.conflict}
						</p>
					)}
				</div>
				<div className="flex shrink-0 gap-2">
					<Button
						variant="outline"
						className="min-h-11 grow sm:w-28 sm:grow-0"
						aria-label={`Reject ${row.studentName}`}
						onClick={() => onAction("reject")}
					>
						Reject
					</Button>
					<Button
						className="min-h-11 grow sm:w-28 sm:grow-0"
						aria-label={
							row.approve.enabled ? `Approve ${row.studentName}` : undefined
						}
						disabled={!row.approve.enabled}
						onClick={() => onAction("approve")}
					>
						{row.approve.label}
					</Button>
				</div>
			</motion.div>
		</li>
	);
}

function InboxZero() {
	return (
		<div className="flex flex-col items-center gap-2 rounded-xl border bg-surface px-4 py-10 text-center">
			<span className="flex size-12 items-center justify-center rounded-full bg-ok-soft text-ok">
				<CheckCircle2 size={24} aria-hidden />
			</span>
			<p className="font-semibold">All caught up</p>
			<p className="flex items-center gap-1 text-sm text-muted-foreground">
				<Inbox size={14} aria-hidden />
				New signups will appear here.
			</p>
		</div>
	);
}

export function AdminToday() {
	const rows = useQuery(api.approvals.listPendingSignups, {});
	const tiles = useQuery(api.approvals.getTodayTiles, {});
	const confirmSignup = useMutation(api.signups.confirmSignup);
	const deleteSignup = useMutation(api.signups.deleteSignup);
	const approveSignups = useMutation(api.approvals.approveSignups);
	const [state, dispatch] = useReducer(reduceQueue, initialApprovalQueue);

	if (!rows || !tiles) return <TodaySkeleton />;

	const groups = queueGroups(rows, state);

	const putBack = (signupId: string, cause?: unknown) => {
		dispatch({ type: "restored", signupId });

		if (cause !== undefined) {
			toast.error(getConvexErrorMessage(cause, "Could not save that change"));
		}
	};

	const approve = (signupId: Id<"signups">, studentName: string) => {
		const saved = confirmSignup({ signupId, confirmed: true });

		const toastId = toast.success(`Approved ${studentName}`, {
			...TOAST_STYLE,
			action: {
				label: "Undo",
				onClick: () => {
					dispatch({ type: "restored", signupId });
					saved
						.then(() => confirmSignup({ signupId, confirmed: false }))
						.catch((cause: unknown) =>
							toast.error(getConvexErrorMessage(cause, "Could not undo")),
						);
				},
			},
		});

		saved.catch((cause: unknown) => {
			toast.dismiss(toastId);
			putBack(signupId, cause);
		});
	};

	const reject = (signupId: Id<"signups">, studentName: string) => {
		let undone = false;
		let committed = false;

		const commit = () => {
			if (undone || committed) return;
			committed = true;
			deleteSignup({ signupId }).catch((cause: unknown) => putBack(signupId, cause));
		};

		toast(`Rejected ${studentName}`, {
			...TOAST_STYLE,
			action: {
				label: "Undo",
				onClick: () => {
					undone = true;
					putBack(signupId);
				},
			},
			onAutoClose: commit,
			onDismiss: commit,
		});
	};

	const handle = (signupId: Id<"signups">, studentName: string, action: QueueAction) => {
		dispatch({ type: "acted", signupId, action });

		if (action === "approve") approve(signupId, studentName);
		else reject(signupId, studentName);
	};

	const approveMany = (signupIds: Array<Id<"signups">>) => {
		for (const signupId of signupIds) dispatch({ type: "acted", signupId, action: "approve" });

		approveSignups({ signupIds }).then(
			(result) => {
				for (const { signupId } of result.skipped) dispatch({ type: "restored", signupId });

				const { title, description } = bulkApprovalSummary(result);

				toast.success(title, {
					...TOAST_STYLE,
					description: description ?? undefined,
					action: {
						label: "Undo",
						onClick: () => {
							for (const signupId of result.approved) dispatch({ type: "restored", signupId });

							Promise.all(
								result.approved.map((signupId) =>
									confirmSignup({ signupId, confirmed: false }),
								),
							).catch((cause: unknown) =>
								toast.error(getConvexErrorMessage(cause, "Could not undo")),
							);
						},
					},
				});
			},
			(cause: unknown) => {
				for (const signupId of signupIds) dispatch({ type: "restored", signupId });

				toast.error(getConvexErrorMessage(cause, "Could not approve those signups"));
			},
		);
	};

	const ids = new Map(rows.map((row) => [row.signupId as string, row.signupId]));

	return (
		<div className="space-y-6 pt-2">
			<dl className="grid grid-cols-3 gap-2 sm:gap-3">
				<Tile label="Pending signups" value={pendingCount(rows, state)} />
				<Tile label="Need staff this week" value={tiles.eventsNeedingStaff} />
				<Tile label="On shift today" value={tiles.studentsOnShiftToday} />
			</dl>
			<section aria-labelledby="approvals-heading" className="space-y-3">
				<h2 id="approvals-heading" className="text-lg font-semibold tracking-tight">
					Approvals
				</h2>
				{groups.length === 0 ? (
					<InboxZero />
				) : (
					groups.map((group) => (
						<section
							key={group.event.id}
							aria-label={group.event.title}
							className="overflow-hidden rounded-xl border bg-surface"
						>
							<header className="flex flex-col gap-2 border-b bg-muted/50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-4">
								<div className="min-w-0">
									<h3 className="font-semibold [overflow-wrap:anywhere]">
										{group.event.title}
									</h3>
									<p className="text-sm tabular-nums text-muted-foreground">
										{format(parseLocalDate(group.event.date), "EEE, MMM d")} ·{" "}
										{formatTimeRange(group.event.startTime, group.event.endTime)}
									</p>
								</div>
								{group.approveFitting && (
									<Button
										variant="outline"
										className="min-h-11 shrink-0"
										onClick={() =>
											approveMany(
												(group.approveFitting?.signupIds ?? []).flatMap((signupId) => {
													const id = ids.get(signupId);

													return id ? [id] : [];
												}),
											)
										}
									>
										{group.approveFitting.label}
									</Button>
								)}
							</header>
							<ul className="divide-y">
								{group.rows.map((row) => (
									<QueueRowItem
										key={row.signupId}
										row={row}
										onAction={(action) => {
											const signupId = ids.get(row.signupId);

											if (signupId) handle(signupId, row.studentName, action);
										}}
									/>
								))}
							</ul>
						</section>
					))
				)}
			</section>
		</div>
	);
}
