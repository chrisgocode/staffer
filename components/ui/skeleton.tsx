import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className: string }) {
	return (
		<span
			aria-hidden="true"
			data-slot="skeleton"
			className={cn("block rounded-md bg-foreground/10 motion-safe:animate-pulse", className)}
		/>
	);
}

export function LoadingRegion({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<div className={className}>
			<output aria-label="Loading" className="sr-only" />
			{children}
		</div>
	);
}
