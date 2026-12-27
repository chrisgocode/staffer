"use client";

import { WhatsNew } from "@/components/whats-new";
import { useQuery } from "convex/react";
import {
	CalendarClock,
	CalendarDays,
	CircleUser,
	ClipboardList,
	House,
	type LucideIcon,
	PanelLeftClose,
	PanelLeftOpen,
	Sun,
	Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useId, useState } from "react";
import { AccountMenu } from "@/components/account-menu";
import { OptionalBoundary, SectionBoundary } from "@/components/error-boundaries";
import { Inbox } from "@/components/inbox";
import { InstallHint } from "@/components/install-hint";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { api } from "@/convex/_generated/api";
import { useOutOfView } from "@/hooks/use-out-of-view";
import { useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed";
import { type AccessKind, resolveAccess } from "@/lib/access";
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
	collapsed,
}: {
	tab: NavigationTab;
	current: boolean;
	pendingCount: number;
	collapsed: boolean;
}) {
	const Icon = TAB_ICONS[tab.key];
	const badge = tabBadge(tab, pendingCount);
	const badgeLabelId = useId();

	return (
		<Link
			href={{ pathname: tab.href }}
			prefetch
			aria-current={current ? "page" : undefined}
			aria-describedby={badge ? badgeLabelId : undefined}
			title={collapsed ? tab.label : undefined}
			className={cn(
				"group flex min-h-14 flex-1 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground aria-[current=page]:text-primary md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-md md:px-3 md:text-sm md:hover:bg-muted md:aria-[current=page]:bg-accent-soft",
				collapsed && "md:justify-center md:px-0",
			)}
		>
			<span className="relative grid place-items-center rounded-full max-md:h-7 max-md:w-12 max-md:group-aria-[current=page]:bg-accent-soft">
				<Icon aria-hidden="true" className="size-5" />
				{badge && (
					<span
						aria-hidden="true"
						className="absolute -top-0.5 left-8 flex h-4 min-w-4 ring-2 ring-surface md:-top-1.5 md:left-3 items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-semibold text-on-accent"
					>
						{badge.count}
					</span>
				)}
			</span>
			<span className={cn(collapsed && "md:sr-only")}>{tab.label}</span>
			{badge && (
				<span id={badgeLabelId} hidden>
					{badge.label}
				</span>
			)}
		</Link>
	);
}

type TabsProps = { kind: AccessKind; activeKey?: NavigationTab["key"]; collapsed: boolean };

function Tabs({ kind, activeKey, collapsed, pendingCount = 0 }: TabsProps & { pendingCount?: number }) {
	return navigationTabs(kind).map((tab) => (
		<TabLink
			key={tab.key}
			tab={tab}
			current={tab.key === activeKey}
			pendingCount={pendingCount}
			collapsed={collapsed}
		/>
	));
}

function ManagerTabs(props: TabsProps) {
	return <Tabs {...props} pendingCount={useQuery(api.signups.getPendingSignupCount, {})} />;
}

function MainTabs(props: TabsProps) {
	const tabs = <Tabs {...props} />;

	if (props.kind !== "admin" && props.kind !== "eventManager") return tabs;

	return (
		<OptionalBoundary fallback={tabs}>
			<ManagerTabs {...props} />
		</OptionalBoundary>
	);
}

function SidebarBrand({ collapsed }: { collapsed: boolean }) {
	return (
		<div
			className={cn(
				"mb-3 hidden items-center gap-2 py-2 md:flex",
				collapsed ? "justify-center" : "px-3",
			)}
		>
			<Image src="/favicon.svg" alt="" width={32} height={32} />
			<span className={cn("text-base font-semibold", collapsed && "sr-only")}>NC Staffer</span>
		</div>
	);
}

function SidebarToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
	const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
	const label = collapsed ? "Expand sidebar" : "Collapse sidebar";

	return (
		<button
			type="button"
			onClick={onToggle}
			aria-controls="main-navigation"
			aria-expanded={!collapsed}
			title={label}
			className={cn(
				"mt-auto hidden size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary md:flex",
				collapsed ? "self-center" : "self-start",
			)}
		>
			<Icon aria-hidden="true" className="size-5" />
			<span className="sr-only">{label}</span>
		</button>
	);
}

export function AppShell({ children }: { children: ReactNode }) {
	const user = useQuery(api.users.getCurrentUser);
	const pathname = usePathname();
	const [titleElement, setTitleElement] = useState<HTMLElement | null>(null);
	const titleCollapsed = useOutOfView(titleElement, TOP_BAR_HEIGHT_PX);
	const sidebar = useSidebarCollapsed();

	const { kind } = resolveAccess(user);
	const active = currentTab(kind, pathname);
	const routeTab = currentTab(pathname.startsWith("/student") ? "student" : "admin", pathname);
	const reserveTitle = kind === "loading" && routeTab !== null;

	return (
		<div
			data-sidebar={sidebar.collapsed ? "collapsed" : "expanded"}
			className="group/shell min-h-dvh md:has-[[data-week-editor]]:h-dvh md:has-[[data-week-editor]]:flex md:has-[[data-week-editor]]:flex-col bg-background motion-safe:transition-[padding] md:pl-60 md:data-[sidebar=collapsed]:pl-16"
		>
			<a href="#main-content" className="fixed top-2 left-2 z-50 h-0 w-0 overflow-hidden rounded-md bg-primary font-medium text-primary-foreground focus:h-11 focus:w-auto focus:px-4 focus:leading-[44px]">
				Skip to content
			</a>
			<nav
				id="main-navigation"
				aria-label="Main"
				className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] motion-safe:transition-[width] md:inset-y-0 md:right-auto md:w-60 md:flex-col md:gap-1 md:overflow-hidden md:border-t-0 md:border-r md:p-3 md:group-data-[sidebar=collapsed]/shell:w-16"
			>
				<SidebarBrand collapsed={sidebar.collapsed} />
				<MainTabs kind={kind} activeKey={active?.key} collapsed={sidebar.collapsed} />
				<SidebarToggle collapsed={sidebar.collapsed} onToggle={sidebar.toggle} />
			</nav>
			<header className="sticky top-0 z-30 flex shrink-0 h-14 items-center gap-2 border-b border-border bg-background px-4 md:px-8">
				<span
					className={cn(
						"text-base font-semibold motion-safe:transition-opacity md:group-has-[[data-week-editor]]/shell:visible md:group-has-[[data-week-editor]]/shell:opacity-100",
						titleCollapsed ? "opacity-100" : "invisible opacity-0",
					)}
				>
					{active?.label}
				</span>
				<div className="ml-auto flex items-center gap-2">
					{["admin", "eventManager", "student"].includes(kind) && (
						<OptionalBoundary>
							<Inbox settingsHref={kind === "admin" ? "/admin/settings" : "/student/settings"} />
						</OptionalBoundary>
					)}
					<AccountMenu />
					<ModeToggle />
				</div>
			</header>
			<main id="main-content" tabIndex={-1} className={cn("scroll-mt-14 outline-none mx-auto w-full px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10 md:has-[[data-week-editor]]:flex md:has-[[data-week-editor]]:min-h-0 md:has-[[data-week-editor]]:flex-1 md:has-[[data-week-editor]]:flex-col md:has-[[data-week-editor]]:py-4", pathname !== "/admin/schedule" && "max-w-6xl md:px-8")}>
				{reserveTitle && <div aria-hidden="true" className="h-14 md:h-16" />}
				{active !== null && (
					<h1
						ref={setTitleElement}
						className="pt-2 pb-2 text-4xl md:pb-4 font-bold tracking-tight md:group-has-[[data-week-editor]]/shell:sr-only"
					>
						{active.label}
					</h1>
				)}
				<SectionBoundary content="this page">{children}</SectionBoundary>
			</main>
			{user && <WhatsNew key={user._id} user={user} />}
			<InstallHint />
		</div>
	);
}
