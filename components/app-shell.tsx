"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "convex/react";
import {
	CalendarClock,
	CalendarDays,
	CircleUser,
	ClipboardList,
	House,
	type LucideIcon,
	Sun,
	Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useId, useState } from "react";
import { AccountMenu } from "@/components/account-menu";
import { InstallHint } from "@/components/install-hint";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { api } from "@/convex/_generated/api";
import { useOutOfView } from "@/hooks/use-out-of-view";
import { resolveAccess } from "@/lib/access";
import {
	currentTab,
	type NavigationTab,
	navigationTabs,
	tabBadge,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";

const TOP_BAR_HEIGHT_PX = 56;

const TAB_ICONS = {
	home: House,
	events: CalendarDays,
	schedule: CalendarClock,
	manage: ClipboardList,
	me: CircleUser,
	today: Sun,
	people: Users,
} as const satisfies Record<NavigationTab["key"], LucideIcon>;

function TabLink({
	tab,
	current,
	pendingCount,
}: {
	tab: NavigationTab;
	current: boolean;
	pendingCount: number;
}) {
	const Icon = TAB_ICONS[tab.key];
	const badge = tabBadge(tab, pendingCount);
	const badgeLabelId = useId();

	return (
		<Link
			href={{ pathname: tab.href }}
			aria-current={current ? "page" : undefined}
			aria-describedby={badge ? badgeLabelId : undefined}
			className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground aria-[current=page]:text-primary md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-md md:px-3 md:text-sm md:hover:bg-muted md:aria-[current=page]:bg-accent-soft"
		>
			<span className="relative">
				<Icon aria-hidden="true" className="size-5" />
				{badge && (
					<span
						aria-hidden="true"
						className="absolute -top-1.5 left-3 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-semibold text-on-accent"
					>
						{badge.count}
					</span>
				)}
			</span>
			{tab.label}
			{badge && (
				<span id={badgeLabelId} hidden>
					{badge.label}
				</span>
			)}
		</Link>
	);
}

export function AppShell({ children }: { children: ReactNode }) {
	const user = useQuery(api.users.getCurrentUser);
	const pathname = usePathname();
	const [titleElement, setTitleElement] = useState<HTMLElement | null>(null);
	const titleCollapsed = useOutOfView(titleElement, TOP_BAR_HEIGHT_PX);

	const { kind } = resolveAccess(user);
	const active = currentTab(kind, pathname);

	const pendingCount =
		useQuery(
			api.signups.getPendingSignupCount,
			kind === "admin" || kind === "eventManager" ? {} : "skip",
		) ?? 0;

	return (
		<div className="min-h-dvh bg-background md:pl-60">
			<nav
				aria-label="Main"
				className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-60 md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-3"
			>
				<div className="mb-3 hidden items-center gap-2 px-3 py-2 md:flex">
					<Image src="/favicon.svg" alt="" width={32} height={32} />
					<span className="text-base font-semibold">NC Event Staffing</span>
				</div>
				{kind === "loading" && (
					<div className="flex w-full justify-around py-3 md:flex-col md:gap-4 md:px-3">
						{["first", "second", "third", "fourth"].map((slot) => (
							<Skeleton key={slot} className="h-9 w-12 md:w-full" />
						))}
					</div>
				)}
				{navigationTabs(kind).map((tab) => (
					<TabLink
						key={tab.key}
						tab={tab}
						current={tab.key === active?.key}
						pendingCount={pendingCount}
					/>
				))}
			</nav>
			<header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background px-4 md:px-8">
				<span
					className={cn(
						"text-base font-semibold transition-opacity",
						titleCollapsed ? "opacity-100" : "invisible opacity-0",
					)}
				>
					{active?.label}
				</span>
				<div className="ml-auto flex items-center gap-2">
					{kind === "loading" ? <Skeleton className="size-8 rounded-full" /> : <AccountMenu />}
					<ModeToggle />
				</div>
			</header>
			<main className="mx-auto w-full max-w-6xl px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:px-8 md:pb-10">
				{kind === "loading" && <Skeleton className="my-4 h-8 w-36" />}
				{active !== null && (
					<h1
						ref={setTitleElement}
						className="pt-2 pb-4 text-4xl font-bold tracking-tight"
					>
						{active.label}
					</h1>
				)}
				{children}
			</main>
			<InstallHint />
		</div>
	);
}
