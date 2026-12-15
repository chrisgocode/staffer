"use client";

import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
	Bell, CalendarCheck, CalendarDays, ClipboardCheck, HandHelping, House,
	type LucideIcon, Megaphone, Smartphone, Users,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { api } from "@/convex/_generated/api";
import { resolveAccess } from "@/lib/access";

type User = NonNullable<FunctionReturnType<typeof api.users.getCurrentUser>>;

type Highlight = [LucideIcon, string, string];

const student: Highlight[] = [
	[House, "A new Home", "See your next shift and upcoming events at a glance."],
	[CalendarCheck, "Smarter signups", "Find events that fit your schedule."],
	[HandHelping, "Shift coverage", "Request coverage or help a teammate."],
	[Bell, "Stay connected", "Sync your calendar and enable push notifications."],
	[Smartphone, "Made for mobile", "Install NC Staffer on your Home Screen."],
];

const manager: Highlight[] = [
	...student,
	[ClipboardCheck, "Manage events", "Create events, review signups, and approve students from the Manage tab."],
];

const admin: Highlight[] = [
	[House, "Today at a glance", "See pending approvals, staffing needs, and who’s working."],
	[ClipboardCheck, "Faster approvals", "Review conflicts and approve multiple signups at once."],
	[CalendarDays, "Improved scheduling", "Build, review, and publish schedules with confidence."],
	[HandHelping, "Shift coverage", "Review requests and confirm replacements."],
	[Users, "Manage from anywhere", "A fully redesigned mobile experience."],
];

function ClaimWelcome({ onClaim }: { onClaim: (claimed: boolean) => void }) {
	const claim = useMutation(api.users.claimRedesignWelcome);
	const requested = useRef(false);

	useEffect(() => {
		if (requested.current) return;
		requested.current = true;
		void claim({}).then(onClaim).catch(() => {
			requested.current = false;
		});
	}, [claim, onClaim]);

	return null;
}

export function WhatsNew({ user, replay = false }: { user: User; replay?: boolean }) {
	const { kind } = resolveAccess(user);
	const [open, setOpen] = useState(false);
	const eligible = kind === "admin" || kind === "student" || kind === "eventManager";

	if (!eligible) return null;

	const highlights = { admin, eventManager: manager, student }[kind];

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			{!replay && !user.seenRedesignWelcome && <ClaimWelcome onClaim={setOpen} />}
			{replay && (
				<DialogTrigger asChild>
					<Button variant="outline" className="min-h-11 w-full">
						<Megaphone aria-hidden /> What’s new
					</Button>
				</DialogTrigger>
			)}
			<DialogContent className="top-auto bottom-0 flex max-h-[94dvh] max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-t-xl rounded-b-none bg-surface p-0 sm:max-w-full md:top-1/2 md:bottom-auto md:max-w-lg md:-translate-y-1/2 md:rounded-xl">
				<div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-5 md:px-7 md:py-6">
					<Image src="/favicon.svg" alt="" width={56} height={56} className="mx-auto" />
					<DialogTitle className="mt-2 text-center text-xl font-bold tracking-tight md:text-2xl">
						Welcome to the new NC Staffer!
					</DialogTitle>
					<DialogDescription className="mx-auto mt-2 max-w-sm text-center text-balance">
						{kind === "admin"
							? "We’ve redesigned NC Staffer to make managing your team simpler."
							: "We’ve redesigned NC Staffer to make managing your shifts easier than ever."}
					</DialogDescription>
					<ul className="mt-5 space-y-4">
						{highlights.map(([Icon, title, detail]) => (
							<li key={title} className="flex items-start gap-3 text-sm">
								<span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-primary">
									<Icon aria-hidden className="size-5" />
								</span>
								<div>
									<p className="font-semibold">{title}</p>
									<p className="text-muted-foreground">{detail}</p>
								</div>
							</li>
						))}
					</ul>
				</div>
				<div className="shrink-0 border-t p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
					<DialogClose asChild><Button className="min-h-11 w-full">Got it</Button></DialogClose>
				</div>
			</DialogContent>
		</Dialog>
	);
}
