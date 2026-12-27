"use client";

import { ConvexAuthNextjsProvider } from "@convex-dev/auth/nextjs";
import {
	ConvexReactClient,
	type MutationOptions,
	type Watch,
	type WatchQueryOptions,
} from "convex/react";
import {
	type ArgsAndOptions,
	type FunctionArgs,
	type FunctionReference,
	type FunctionReference_future,
	type FunctionReturnType,
	getFunctionName,
	type OptionalRestArgs,
} from "convex/server";
import { convexToJson } from "convex/values";
import { posthog } from "posthog-js";
import type { ReactNode } from "react";
import { AnalyticsIdentity } from "@/components/analytics-identity";
import { OptionalBoundary } from "@/components/error-boundaries";
import { convexFailureReport } from "@/lib/error-report";
import { createQueryKeeper, KEEP_QUERY_MS, KEPT_QUERY_LIMIT } from "@/lib/kept-queries";

function reportUnexpected(cause: unknown): never {
	const report = convexFailureReport(cause);

	if (report) posthog.captureException(cause, report);

	throw cause;
}

class ReportingConvexClient extends ConvexReactClient {
	private readonly keeper = createQueryKeeper({
		keepMs: KEEP_QUERY_MS,
		limit: KEPT_QUERY_LIMIT,
		startTimer: (run, ms) => {
			const timer = setTimeout(run, ms);

			return () => clearTimeout(timer);
		},
	});

	override watchQuery<
		Query extends FunctionReference<"query"> | FunctionReference_future<"query">,
	>(
		query: Query,
		...argsAndOptions: ArgsAndOptions<Query, WatchQueryOptions>
	): Watch<FunctionReturnType<Query>> {
		const watch = super.watchQuery(query, ...argsAndOptions);
		const key = JSON.stringify([getFunctionName(query), convexToJson(argsAndOptions[0] ?? {})]);

		const hasFailed = () => {
			try {
				watch.localQueryResult();

				return false;
			} catch {
				return true;
			}
		};

		return {
			...watch,
			onUpdate: (callback) =>
				this.keeper.subscribe(
					key,
					{ subscribe: (listener) => watch.onUpdate(listener), hasFailed },
					callback,
				),
		};
	}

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
			<OptionalBoundary>
				<AnalyticsIdentity />
			</OptionalBoundary>
			{children}
		</ConvexAuthNextjsProvider>
	);
}
