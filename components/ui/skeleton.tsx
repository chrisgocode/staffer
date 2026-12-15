import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, children }: { className: string; children?: ReactNode }) {
	return (
		<span
			aria-hidden="true"
			data-slot="skeleton"
			className={cn(
				"block rounded-md bg-foreground/10 text-transparent motion-safe:animate-pulse",
				className,
			)}
		>
			{children}
		</span>
	);
}

export function LoadingRegion({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div>
			<output aria-label="Loading" className="sr-only" />
			<div
				inert
				aria-hidden="true"
				data-slot="skeleton"
				className={cn("loading-preview", className)}
			>
				{children}
			</div>
		</div>
	);
}
