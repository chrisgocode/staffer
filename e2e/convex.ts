import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { z } from "zod";
import { localConvexEnv } from "../scripts/local-convex-env";

config({ path: ".env.local", quiet: true });

const deploymentConfig = z.object({
	deploymentName: z.string(),
	ports: z.object({ cloud: z.number().int().min(1).max(65535) }),
	adminKey: z.string().min(1),
});

const mutationResult = z.discriminatedUnion("status", [
	z.object({ status: z.literal("success"), value: z.unknown() }),
	z.object({ status: z.literal("error"), errorMessage: z.string() }),
]);

export type AccessGrant = {
	role: "ADMIN" | "STUDENT";
	canManageEvents: boolean;
};

export type StaffShift = {
	staffEmail: string;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
};

export type ClassMeeting = {
	days: string;
	startTime: string;
	endTime: string;
	dates: string;
};

type ConvexArgs = Record<
	string,
	string | number | boolean | StaffShift[] | ClassMeeting[] | undefined
>;

async function convexRun(functionName: string, args: ConvexArgs) {
	const env = localConvexEnv(process.env);

	const { deploymentName, ports, adminKey } = deploymentConfig.parse(
		JSON.parse(readFileSync(".convex/local/default/config.json", "utf8")),
	);

	if (env.CONVEX_DEPLOYMENT?.split(":")[1] !== deploymentName) {
		throw new Error("Browser tests require the project's local Convex deployment");
	}

	const response = await fetch(`http://127.0.0.1:${ports.cloud}/api/mutation`, {
		method: "POST",
		redirect: "error",
		headers: {
			Authorization: `Convex ${adminKey}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ path: functionName, args: [args], format: "convex_encoded_json" }),
	});

	const result = mutationResult.parse(await response.json());

	if (result.status === "error") throw new Error(result.errorMessage);

	return result.value;
}

async function convexRunForString(functionName: string, args: ConvexArgs) {
	return z.string().parse(await convexRun(functionName, args));
}

export async function seedAccessGrant(email: string, grant: AccessGrant) {
	await convexRun("e2e:seedAccessGrant", { email, ...grant });
}

export async function revokeAccessGrant(email: string) {
	await convexRun("e2e:revokeAccessGrant", { email });
}

export async function seedClassSchedule(email: string, classes: ClassMeeting[]) {
	await convexRun("e2e:seedClassSchedule", { email, classes });
}

export async function purgeAccount(email: string) {
	await convexRun("e2e:purgeAccount", { email });
}

export async function seedEvent(
	ownerEmail: string,
	event: {
		title?: string;
		description?: string;
		location?: string;
		startTime?: string;
		endTime?: string;
		spotsTotal?: number;
		daysFromToday?: number;
	} = {},
) {
	return await convexRunForString("e2e:seedEvent", { ownerEmail, ...event });
}

export async function seedSemester(
	ownerEmail: string,
	semester: { semester?: string; startDate?: string; endDate?: string } = {},
) {
	return await convexRunForString("e2e:seedSemester", {
		ownerEmail,
		...semester,
	});
}

export async function seedStaffSchedule(
	ownerEmail: string,
	schedule: { semester?: string; shifts: StaffShift[] },
) {
	return await convexRunForString("e2e:seedStaffSchedule", {
		ownerEmail,
		...schedule,
	});
}
