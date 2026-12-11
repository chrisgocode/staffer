"use client";

import { useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function ResponsiveSheet({
	open,
	onOpenChange,
	title,
	children,
	footer,
	fullHeight = false,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	children: ReactNode;
	footer: ReactNode;
	fullHeight?: boolean;
}) {
	const [expanded, setExpanded] = useState(false);
	const start = useRef(0);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				aria-describedby={undefined}
				className={cn(
					"top-auto bottom-0 flex max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-t-xl rounded-b-none bg-surface p-0 transition-[height] motion-reduce:transition-none sm:max-w-full md:top-1/2 md:bottom-auto md:h-auto md:max-h-[90dvh] md:max-w-xl md:-translate-y-1/2 md:rounded-xl",
					fullHeight || expanded
						? "h-[calc(100dvh-env(safe-area-inset-top))]"
						: "h-[65dvh]",
				)}
			>
				{!fullHeight && (
					<button
						type="button"
						className="mx-auto flex h-11 w-24 shrink-0 touch-none items-center justify-center md:hidden"
						aria-label={expanded ? "Collapse sheet" : "Expand sheet"}
						aria-expanded={expanded}
						onPointerDown={(e) => {
							start.current = e.clientY;
							e.currentTarget.setPointerCapture(e.pointerId);
						}}
						onPointerUp={(e) => {
							const delta = e.clientY - start.current;

							if (Math.abs(delta) > 12) setExpanded(delta < 0);
						}}
						onClick={(e) => {
							if (!e.detail || Math.abs(e.clientY - start.current) <= 12)
								setExpanded(!expanded);
						}}
					>
						<span className="h-1 w-10 rounded-full bg-muted-foreground" />
					</button>
				)}
				<DialogTitle
					className={cn(
						"shrink-0 px-5 pr-16 pb-4 text-xl leading-tight md:pt-5",
						fullHeight && "pt-5",
					)}
				>
					<span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span>
				</DialogTitle>
				<div className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 pb-5 [overflow-wrap:anywhere]">
					{children}
				</div>
				{footer !== false && footer !== null && (
					<div className="shrink-0 border-t p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
						{footer}
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}
