"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
	return (
		<SwitchPrimitive.Root
			data-slot="switch"
			className={cn(
				"group inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
				className,
			)}
			{...props}
		>
			<span className="flex h-6 w-11 items-center rounded-full bg-input p-0.5 motion-safe:transition-colors group-data-[state=checked]:bg-primary">
				<SwitchPrimitive.Thumb className="block size-5 rounded-full bg-background shadow-sm motion-safe:transition-transform data-[state=checked]:translate-x-5" />
			</span>
		</SwitchPrimitive.Root>
	);
}
