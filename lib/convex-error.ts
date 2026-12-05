import { ConvexError } from "convex/values";
import { z } from "zod";

const errorMessage = z.string();

export function getConvexErrorMessage(cause: unknown, fallback: string) {
	if (!(cause instanceof ConvexError)) return fallback;

	const message = errorMessage.safeParse(cause.data);

	return message.success ? message.data : fallback;
}
