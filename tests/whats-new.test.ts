import { expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { newBackend, signIn } from "./support/convex";

test("only the first visit per account claims the redesign welcome", async () => {
	const t = newBackend();
	const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
	const admin = await signIn(t, { name: "Alex Admin", role: "ADMIN" });
	const claim = () => student.as.mutation(api.users.claimRedesignWelcome, {});

	expect(await claim()).toBe(true);
	expect(await claim()).toBe(false);
	expect((await student.as.query(api.users.getCurrentUser, {}))?.seenRedesignWelcome).toBe(true);
	expect(await admin.as.mutation(api.users.claimRedesignWelcome, {})).toBe(true);
});
