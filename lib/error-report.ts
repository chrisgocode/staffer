import { ConvexError } from "convex/values";

const CONVEX_FUNCTION = /^\[CONVEX [A-Z]+\(([^)]+)\)\]/;
const REQUEST_ID = /\[Request ID: ([^\]]+)\]/;

export function convexFailureReport(cause: unknown): Record<string, string> | null {
	if (cause instanceof ConvexError) return null;

	const message = cause instanceof Error ? cause.message : "";
	const convexFunction = CONVEX_FUNCTION.exec(message)?.[1];
	const requestId = REQUEST_ID.exec(message)?.[1];

	return {
		...(convexFunction && { convex_function: convexFunction }),
		...(requestId && { convex_request_id: requestId }),
	};
}
