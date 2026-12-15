"use client";

import { Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstallHint } from "@/hooks/use-install-hint";

export function InstallHint() {
	const { shown, dismiss } = useInstallHint();

	if (!shown) return null;

	return (
		<section
			aria-label="Add to Home Screen"
			className="fixed inset-x-3 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-50 flex items-center gap-3 rounded-lg border border-border bg-card py-2 pr-2 pl-4 shadow-lg md:inset-x-auto md:bottom-4 md:left-64 md:w-96"
		>
			<Share aria-hidden="true" className="size-5 shrink-0 text-primary" />
			<p className="flex-1 text-sm">
				Install this app: tap <strong>Share</strong>, then{" "}
				<strong>Add to Home Screen</strong>.
			</p>
			<Button
				variant="ghost"
				size="icon"
				aria-label="Dismiss hint"
				onClick={dismiss}
			>
				<X aria-hidden="true" />
			</Button>
		</section>
	);
}
