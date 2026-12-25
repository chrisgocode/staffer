import { convexTest } from "convex-test";
import { api } from "../../convex/_generated/api";
import { ConvexError } from "convex/values";
import { z } from "zod";
import type { Id } from "../../convex/_generated/dataModel";
import { saveGrant } from "../../convex/grantLifecycle";
import schema from "../../convex/schema";
import posthogSchema from "../../node_modules/@posthog/convex/src/events-only/schema";

const convexDir = `${import.meta.dir}/../../convex`;

const modules = Object.fromEntries(
	[...new Bun.Glob("**/*.{ts,js}").scanSync(convexDir)].flatMap((path) =>
		path.endsWith(".d.ts")
			? []
			: [[`../../convex/${path}`, () => import(`${convexDir}/${path}`)] as const],
	),
);

const posthogDir = `${import.meta.dir}/../../node_modules/@posthog/convex/src/events-only`;

const posthogModules = Object.fromEntries(
	[...new Bun.Glob("**/*.ts").scanSync(posthogDir)].flatMap((path) =>
		path.endsWith(".test.ts")
			? []
			: [[`./posthog/${path}`, () => import(`${posthogDir}/${path}`)] as const],
	),
);

export type Backend = ReturnType<typeof newBackend>;

type Role = "ADMIN" | "STUDENT";

type ClassMeeting = {
	days: string;
	startTime: string;
	endTime: string;
	dates: string;
};

export function newBackend({ transactionLimits = false } = {}) {
	const t = convexTest({ schema, modules, transactionLimits });

	t.registerComponent("posthog", posthogSchema, posthogModules);

	return t;
}

export async function signIn(
	t: Backend,
	{
		name,
		role,
		status = "ACTIVE",
		canManageEvents = false,
		classSchedule,
	}: {
		name: string;
		role: Role;
		status?: "ACTIVE" | "REVOKED";
		canManageEvents?: boolean;
		classSchedule?: ClassMeeting[];
	},
) {
	const email = `${name.toLowerCase().replaceAll(" ", ".")}@bu.edu`;

	const userId = await t.run(async (ctx) => {
		const id = await ctx.db.insert("users", {
			name,
			email,
			schedule: classSchedule && {
				current: {
					fileId: await ctx.storage.store(
						new Blob(["%PDF"], { type: "application/pdf" }),
					),
					classes: classSchedule,
				},
			},
		});

		if (status === "REVOKED") {
			await ctx.db.insert("accessGrants", {
				email,
				role,
				status,
				userId: id,
			});
		} else {
			await saveGrant(ctx.db, {
				email,
				grant: null,
				userId: id,
				state:
					role === "ADMIN"
						? { status, role }
						: { status, role, canManageEvents },
			});
		}

		return id;
	});

	return {
		userId,
		email,
		as: t.withIdentity({ subject: `${userId}|session`, name, email }),
	};
}

export async function createEvent(
	t: Backend,
	createdBy: Id<"users">,
	overrides: Partial<{
		title: string;
		date: string;
		startTime: string;
		endTime: string;
		spotsTotal: number;
		spotsAvailable: number;
	}> = {},
) {
	return await t.run((ctx) =>
		ctx.db.insert("events", {
			title: "Open House",
			location: "Main Hall",
			date: "2026-03-10",
			startTime: "10:00",
			endTime: "14:00",
			spotsTotal: 2,
			spotsAvailable: 2,
			updatedAt: 0,
			createdBy,
			...overrides,
		}),
	);
}

export async function createSemester(
	t: Backend,
	overrides: Partial<{
		semester: string;
		startDate: string;
		endDate: string;
	}> = {},
) {
	return await t.run((ctx) =>
		ctx.db.insert("semesters", {
			semester: "Spring 2026",
			startDate: "2026-01-20",
			endDate: "2026-05-06",
			createdAt: 0,
			...overrides,
		}),
	);
}

export async function studentWithClasses(
	t: Backend,
	name: string,
	classes: Array<Partial<ClassMeeting>> = [{}],
) {
	return await signIn(t, {
		name,
		role: "STUDENT",
		classSchedule: classes.map((meeting) => ({
			days: "MoWe",
			startTime: "12:30 pm",
			endTime: "1:45 pm",
			dates: "1/20 - 5/6",
			...meeting,
		})),
	});
}

export async function publishStaffSchedule(
	t: Backend,
	createdBy: Id<"users">,
	{
		semester = "Spring 2026",
		shifts,
	}: {
		semester?: string;
		shifts: Array<{
			userId: Id<"users">;
			dayOfWeek: number;
			startTime: string;
			endTime: string;
		}>;
	},
) {
	return await t.run(async (ctx) => {
		const scheduleId = await ctx.db.insert("staffSchedules", {
			semester,
			createdAt: 0,
			createdBy,
			status: "PUBLISHED",
		});

		await Promise.all(
			shifts.map((shift) => ctx.db.insert("staffShifts", { scheduleId, ...shift })),
		);

		return scheduleId;
	});
}

export async function publishSchedule(
	admin: { as: ReturnType<Backend["withIdentity"]> },
	{
		semester = "Spring 2026",
		shifts,
	}: {
		semester?: string;
		shifts: Array<{
			userId: Id<"users">;
			dayOfWeek: number;
			startTime: string;
			endTime: string;
		}>;
	},
) {
	await admin.as.mutation(api.schedule.drafts.saveScheduleDraft, { semester, shifts });

	return await admin.as.mutation(api.schedule.drafts.publishScheduleDraft, { semester });
}

export async function createSignup(
	t: Backend,
	{
		eventId,
		student,
		status,
		timeslots = [{ startTime: "10:00", endTime: "11:00" }],
	}: {
		eventId: Id<"events">;
		student: { userId: Id<"users"> };
		status: "PENDING" | "SCHEDULED";
		timeslots?: Array<{ startTime: string; endTime: string }>;
	},
) {
	return await t.run(async (ctx) => {
		const user = await ctx.db.get("users", student.userId);
		const event = await ctx.db.get("events", eventId);

		if (!user || !event) throw new Error("Signup needs a real student and event");

		if (status === "SCHEDULED") {
			await ctx.db.patch("events", eventId, {
				spotsAvailable: event.spotsAvailable - 1,
			});
		}

		return await ctx.db.insert("signups", {
			eventId,
			studentId: user._id,
			studentName: user.name,
			studentEmail: user.email,
			status,
			timeslots,
		});
	});
}

export async function rejectionOf(promise: Promise<unknown>): Promise<string> {
	try {
		await promise;
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}

	throw new Error("Expected the promise to reject");
}

export async function ruleViolationOf(promise: Promise<unknown>): Promise<string> {
	try {
		await promise;
	} catch (error) {
		const sentence = z.string().safeParse(
			error instanceof ConvexError ? error.data : undefined,
		);

		if (sentence.success) return sentence.data;

		throw new Error("Expected a ConvexError rule violation carrying a sentence", {
			cause: error,
		});
	}

	throw new Error("Expected the promise to reject");
}
