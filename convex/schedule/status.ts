import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

type ScheduleStatus = NonNullable<Doc<"staffSchedules">["status"]>;

export function effectiveStatus(schedule: Doc<"staffSchedules">): ScheduleStatus {
	return schedule.status ?? (schedule.isActive ? "PUBLISHED" : "SUPERSEDED");
}

export async function schedulesOfSemester(ctx: QueryCtx, semester: string) {
	return await ctx.db
		.query("staffSchedules")
		.withIndex("by_semester_and_status", (q) => q.eq("semester", semester))
		.collect();
}

export async function findScheduleWithStatus(
	ctx: QueryCtx,
	semester: string,
	status: ScheduleStatus,
) {
	const schedules = await schedulesOfSemester(ctx, semester);

	return schedules.find((schedule) => effectiveStatus(schedule) === status);
}

export async function listPublishedSchedules(ctx: QueryCtx) {
	const [legacy, published] = await Promise.all(
		([undefined, "PUBLISHED"] as const).map((status) =>
			ctx.db
				.query("staffSchedules")
				.withIndex("by_status", (q) => q.eq("status", status))
				.collect(),
		),
	);

	return [...legacy, ...published]
		.filter((schedule) => effectiveStatus(schedule) === "PUBLISHED")
		.toSorted((a, b) => b.createdAt - a.createdAt);
}
