"use client";

import { posthog } from "posthog-js";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { convexFailureReport } from "@/lib/error-report";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
	useEffect(() => {
		posthog.captureException(error, convexFailureReport(error) ?? {});
	}, [error]);

	return (
		<main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
			<h1 className="text-3xl font-semibold">Something went wrong</h1>
			<p className="text-muted-foreground">
				Your access may have changed. Reload to continue.
			</p>
			<Button onClick={() => window.location.reload()}>Reload</Button>
		</main>
	);
}
