"use client";

import { Button } from "@/components/ui/button";

/**
 * Pages load data immediately because middleware already let the user in. If
 * their access was revoked since, the server rejects the query and this shows.
 * A full reload sends the request back through middleware, which redirects them.
 */
export default function ErrorPage() {
	return (
		<main className="flex min-h-screen flex-col items-center justify-center gap-4 p-4 text-center">
			<h1 className="text-2xl font-semibold">Something went wrong</h1>
			<p className="text-muted-foreground">
				Your access may have changed. Reload to continue.
			</p>
			<Button onClick={() => window.location.reload()}>Reload</Button>
		</main>
	);
}
