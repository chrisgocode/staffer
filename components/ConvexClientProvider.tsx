"use client";

import { ConvexAuthNextjsProvider } from "@convex-dev/auth/nextjs";
import { ConvexReactClient, type MutationOptions } from "convex/react";
import type {
	ArgsAndOptions,
	FunctionArgs,
	FunctionReference,
	FunctionReference_future,
	FunctionReturnType,
	OptionalRestArgs,
} from "convex/server";
import { posthog } from "posthog-js";
import type { ReactNode } from "react";
import { AnalyticsIdentity } from "@/components/analytics-identity";
import { convexFailureReport } from "@/lib/error-report";

function reportUnexpected(cause: unknown): never {
	const report = convexFailureReport(cause);

	if (report) posthog.captureException(cause, report);

	throw cause;
}

class ReportingConvexClient extends ConvexReactClient {
	override mutation<
		Mutation extends FunctionReference<"mutation"> | FunctionReference_future<"mutation">,
	>(
		mutation: Mutation,
		...argsAndOptions: ArgsAndOptions<Mutation, MutationOptions<FunctionArgs<Mutation>>>
	): Promise<FunctionReturnType<Mutation>> {
		return super.mutation(mutation, ...argsAndOptions).catch(reportUnexpected);
	}

	override action<
		Action extends FunctionReference<"action"> | FunctionReference_future<"action">,
	>(action: Action, ...args: OptionalRestArgs<Action>): Promise<FunctionReturnType<Action>> {
		return super.action(action, ...args).catch(reportUnexpected);
	}
}

const convex = new ReportingConvexClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export default function ConvexClientProvider({
	children,
}: {
	children: ReactNode;
}) {
	return (
		<ConvexAuthNextjsProvider client={convex}>
			<AnalyticsIdentity />
			{children}
		</ConvexAuthNextjsProvider>
	);
}
