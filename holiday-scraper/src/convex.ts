import { fetchOrExplain } from "./http";
import type { Holiday, SemesterDates } from "./calendar";

const MAX_DETAIL_LENGTH = 500;

export type ConvexEnv = { CONVEX_URL: string; CONVEX_API_KEY: string };

export async function uploadSemesters(
	env: ConvexEnv,
	semesters: SemesterDates[],
): Promise<void> {
	await post(env, "/calendar/uploadSemesters", { semesters });
}

export async function uploadHolidays(
	env: ConvexEnv,
	holidays: Holiday[],
): Promise<void> {
	await post(env, "/calendar/uploadHolidays", { holidays });
}

async function post(
	env: ConvexEnv,
	path: string,
	body: { semesters: SemesterDates[] } | { holidays: Holiday[] },
): Promise<void> {
	const response = await fetchOrExplain(new URL(path, env.CONVEX_URL), "Convex", "POST", {
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${env.CONVEX_API_KEY}`,
		},
		body: JSON.stringify(body),
	});

	if (!response.ok) {
		const detail = (await response.text()).slice(0, MAX_DETAIL_LENGTH);
		throw new Error(
			`Convex answered ${response.status} to POST ${path}: ${detail}`,
		);
	}
}
