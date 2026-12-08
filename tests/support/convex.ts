import { convexTest } from "convex-test";
import type { Id } from "../../convex/_generated/dataModel";
import { saveGrant } from "../../convex/grantLifecycle";
import schema from "../../convex/schema";

const convexDir = `${import.meta.dir}/../../convex`;

// Bun has no import.meta.glob, so build the lazy module map convex-test expects.
// Modules load on first use and stay cached by Bun across every test file.
const modules = Object.fromEntries(
	[...new Bun.Glob("**/*.{ts,js}").scanSync(convexDir)].flatMap((path) =>
		path.endsWith(".d.ts")
			? []
			: [[`../../convex/${path}`, () => import(`${convexDir}/${path}`)] as const],
	),
);

export type Backend = ReturnType<typeof newBackend>;

type Role = "ADMIN" | "STUDENT";

/** A fresh, empty in-memory Convex deployment. Cheap enough to make per test. */
export function newBackend() {
	return convexTest(schema, modules);
}

/** Creates a signed-in user with an access grant and returns a client acting as them. */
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
		classSchedule?: Array<{
			days: string;
			startTime: string;
			endTime: string;
			dates: string;
		}>;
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

/**
 * Resolves to the error message a promise rejects with. Bun types `.rejects`
 * matchers as synchronous, so awaiting them trips the type-aware linter.
 */
export async function rejectionOf(promise: Promise<unknown>): Promise<string> {
	try {
		await promise;
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}

	throw new Error("Expected the promise to reject");
}
