import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { config } from "dotenv";
import { z } from "zod";
import { localConvexEnv } from "../scripts/local-convex-env";

config({ path: ".env.local", quiet: true });

const run = promisify(execFile);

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
	const { stdout } = await run(
		"bunx",
		["convex", "run", functionName, JSON.stringify(args)],
		{ env: localConvexEnv(process.env) },
	);

	return stdout;
}

async function convexRunForString(functionName: string, args: ConvexArgs) {
	return z.string().parse(JSON.parse(await convexRun(functionName, args)));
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
