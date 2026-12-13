"use client";

import { useMutation, useQuery } from "convex/react";
import {
	Bell,
	BellOff,
	BellRing,
	CalendarCheck,
	CalendarClock,
	CalendarDays,
	CalendarPlus,
	CalendarX2,
	FileWarning,
	HandHelping,
	type LucideIcon,
	UserMinus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { usePhone } from "@/hooks/use-phone";
import { usePushDevice } from "@/hooks/use-push-device";
import { inboxBadge, isAppRoute, receivedAt } from "@/lib/inbox";
import { cn } from "@/lib/utils";

const KIND_ICONS = {
	signupApproved: CalendarCheck,
	signupRejected: CalendarX2,
	signupRemoved: CalendarX2,
	signupCancelled: UserMinus,
	eventChanged: CalendarClock,
	eventCancelled: CalendarX2,
	schedulePublished: CalendarDays,
	scheduleUploadRejected: FileWarning,
	coverageOffered: HandHelping,
	coverageApproved: CalendarCheck,
	coverageAssigned: CalendarPlus,
	coverageFilled: CalendarX2,
	coverageWithdrawn: CalendarX2,
} satisfies Record<Doc<"notifications">["kind"], LucideIcon>;

function InboxList({ onOpen }: { onOpen: (url: string, id: Id<"notifications">, read: boolean) => void }) {
	const items = useQuery(api.inbox.list);
	const [now] = useState(() => Date.now());

	if (items === undefined) {
		return (
			<div aria-busy="true" aria-label="Loading notifications" className="grid gap-3 py-2">
				{[0, 1, 2].map((key) => <Skeleton key={key} className="h-16 rounded-lg" />)}
			</div>
		);
	}

	if (!items.length) {
		return (
			<div className="grid justify-items-center gap-2 px-4 py-10 text-center">
				<span className="grid size-12 place-items-center rounded-full bg-accent-soft text-primary"><Bell aria-hidden className="size-5" /></span>
				<p className="font-semibold">You&apos;re all caught up</p>
				<p className="max-w-64 text-sm text-muted-foreground">Signup decisions, event changes and new schedules show up here.</p>
			</div>
		);
	}

	return (
		<ul className="-mx-2 grid gap-1">
			{items.map(({ _id, kind, title, body, url, read, createdAt }) => {
				const Icon = KIND_ICONS[kind];

				return (
					<li key={_id}>
						<button type="button" onClick={() => onOpen(url, _id, read)}
							className={cn("flex w-full items-start gap-3 rounded-lg p-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none", !read && "bg-accent-soft/60")}>
							<span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-primary"><Icon aria-hidden className="size-4" /></span>
							<span className="grid min-w-0 flex-1 gap-0.5">
								<span className="flex items-baseline justify-between gap-2">
									<span className={cn("text-sm", read ? "font-medium" : "font-semibold")}>{title}</span>
									<span className="shrink-0 text-xs text-muted-foreground">{receivedAt(createdAt, now)}</span>
								</span>
								<span className="text-sm text-muted-foreground">{body}</span>
							</span>
							{!read && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary"><span className="sr-only">Unread</span></span>}
						</button>
					</li>
				);
			})}
		</ul>
	);
}

const DEVICE_COPY = {
	off: "Get these as notifications on this device, even when the app is closed.",
	on: "Notifications are on for this device.",
	install: "To get notifications on iPhone, add NC Staffing to your Home Screen, then open it from there.",
	blocked: "Notifications are blocked for NC Staffing. Allow them in your browser or phone settings.",
};

function DeviceNotifications({ push }: { push: ReturnType<typeof usePushDevice> }) {
	const sendTest = useMutation(api.push.sendTest);
	const [tested, setTested] = useState(false);

	if (push.state === "unavailable") return null;

	const Icon = push.state === "blocked" ? BellOff : BellRing;

	return (
		<section aria-label="Notifications on this device" className="mt-3 grid gap-3 rounded-lg border p-3">
			<div className="flex items-start gap-3">
				<Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
				<p className="text-sm text-muted-foreground">{DEVICE_COPY[push.state]}</p>
			</div>
			{push.state === "off" && <Button className="min-h-11" onClick={() => void push.turnOn()}>Turn on notifications</Button>}
			{push.state === "on" && (
				<div className="flex flex-wrap gap-2">
					<Button variant="outline" className="min-h-11" onClick={() => void sendTest().then(() => setTested(true))}>{tested ? "Test sent" : "Send a test"}</Button>
					<Button variant="ghost" className="min-h-11" onClick={() => void push.turnOff()}>Turn off</Button>
				</div>
			)}
			{push.problem && <p role="alert" className="text-sm text-destructive">{push.problem}</p>}
		</section>
	);
}

export function Inbox() {
	const phone = usePhone();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const unread = useQuery(api.inbox.unreadCount) ?? 0;
	const markRead = useMutation(api.inbox.markRead);
	const markAllRead = useMutation(api.inbox.markAllRead);
	const badge = inboxBadge(unread);
	const push = usePushDevice();

	useEffect(() => {
		if (!("setAppBadge" in navigator)) return;

		const update = unread > 0 ? navigator.setAppBadge(unread) : navigator.clearAppBadge();

		update.catch(() => undefined);
	}, [unread]);

	const openItem = (url: string, notificationId: Id<"notifications">, read: boolean) => {
		if (!read) void markRead({ notificationId });

		setOpen(false);

		if (isAppRoute(url)) router.push(url);
	};

	const markAll = unread > 0 ? (
		<Button variant="ghost" className="min-h-11" onClick={() => void markAllRead()}>Mark all as read</Button>
	) : null;

	const trigger = (
		<Button variant="ghost" className="relative size-11 rounded-full" aria-label={badge?.label ?? "Notifications"}
			onClick={phone ? () => setOpen(true) : undefined}>
			<Bell aria-hidden className="size-5" />
			{badge && (
				<span aria-hidden className="absolute top-1 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-semibold text-on-accent ring-2 ring-background">
					{badge.text}
				</span>
			)}
		</Button>
	);

	if (phone) {
		return (
			<>
				{trigger}
				<ResponsiveSheet open={open} onOpenChange={setOpen} title="Notifications" footer={markAll}>
					{open && <InboxList onOpen={openItem} />}
					{open && <DeviceNotifications push={push} />}
				</ResponsiveSheet>
			</>
		);
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>{trigger}</PopoverTrigger>
			<PopoverContent align="end" className="w-96 p-0">
				<div className="flex min-h-14 items-center justify-between border-b px-4">
					<h2 className="font-semibold">Notifications</h2>
					{markAll}
				</div>
				<div className="max-h-[min(70vh,32rem)] overflow-y-auto p-3">
					{open && <InboxList onOpen={openItem} />}
					{open && <DeviceNotifications push={push} />}
				</div>
			</PopoverContent>
		</Popover>
	);
}
