"use client";

import { useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";
import { type AccessKind, redirectFor, resolveAccess } from "@/lib/access";

/**
 * Loads the current user and redirects them away unless their access state is
 * one of `allowed`. Pages call this instead of writing their own redirect.
 *
 * `allowed` must be a module-level constant so the effect does not re-run.
 */
export function useRequireAccess(allowed: readonly AccessKind[]) {
	const router = useRouter();
	const user = useQuery(api.users.getCurrentUser);
	const { kind } = resolveAccess(user);

	useEffect(() => {
		const destination = redirectFor(kind, allowed);

		// Navigation is a side effect of the access state, not a response to an event.
		// oxlint-disable-next-line react-you-might-not-need-an-effect/no-event-handler
		if (destination !== null) router.replace(destination);
	}, [kind, allowed, router]);

	return { user, isAllowed: allowed.includes(kind) };
}
