import { convexAuthNextjsToken } from "@convex-dev/auth/nextjs/server";
import { fetchAction } from "convex/nextjs";
import { api } from "@/convex/_generated/api";

export const dynamic = "force-dynamic";

const PRIVATE = {
	"Cache-Control": "private, no-store",
	"X-Content-Type-Options": "nosniff",
};

export async function GET() {
	const token = await convexAuthNextjsToken();

	const file = token
		? await fetchAction(api.users.scheduleFile, {}, { token })
		: null;

	if (!file) return new Response("Schedule not found", { status: 404, headers: PRIVATE });

	return new Response(file.bytes, {
		headers: {
			...PRIVATE,
			"Content-Type": "application/pdf",
			"Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
		},
	});
}
