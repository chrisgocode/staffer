"use client";

import { ConvexError } from "convex/values";
import { catchError, type ErrorInfo } from "next/error";
import { posthog } from "posthog-js";
import { type ReactNode, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { convexFailureReport } from "@/lib/error-report";

function useContainedFailure({ error }: ErrorInfo) {
	useEffect(() => {
		posthog.captureException(error, convexFailureReport(error) ?? {});
	}, [error]);

	if (error instanceof ConvexError) throw error;
}

export const SectionBoundary = catchError(function SectionProblem(
	{ content }: { content: string },
	failure,
) {
	useContainedFailure(failure);

	return (
		<div
			role="alert"
			className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-surface p-4"
		>
			<p className="text-sm text-muted-foreground">Couldn&apos;t load {content}.</p>
			<Button variant="outline" onClick={failure.reset}>Try again</Button>
		</div>
	);
});

export const OptionalBoundary = catchError(function OptionalProblem(
	{ fallback }: { fallback?: ReactNode },
	failure,
) {
	useContainedFailure(failure);

	return fallback;
});
