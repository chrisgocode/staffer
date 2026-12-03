import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { type Backend, newBackend, signIn } from "./support/convex";

function upload(t: Backend) {
	return t.run((ctx) => ctx.storage.store(new Blob(["avatar"])));
}

function stored(t: Backend, id: Id<"_storage">) {
	return t.run(async (ctx) => (await ctx.storage.getUrl(id)) !== null);
}

describe("profile avatar", () => {
	test("replacing or removing an avatar deletes the old file", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const first = await upload(t);
		const second = await upload(t);

		await student.as.mutation(api.users.updateUserAvatar, { storageId: first });
		await student.as.mutation(api.users.updateUserAvatar, { storageId: second });
		expect(await stored(t, first)).toBe(false);
		expect(await stored(t, second)).toBe(true);
		expect((await student.as.query(api.users.getCurrentUser, {}))?.imageUrl).toBeString();

		await student.as.mutation(api.users.deleteUserAvatar, {});
		expect(await stored(t, second)).toBe(false);
		expect((await student.as.query(api.users.getCurrentUser, {}))?.imageUrl).toBeUndefined();
	});

	test("re-saving the same avatar keeps the file", async () => {
		const t = newBackend();
		const student = await signIn(t, { name: "Sam Student", role: "STUDENT" });
		const file = await upload(t);

		await student.as.mutation(api.users.updateUserAvatar, { storageId: file });
		await student.as.mutation(api.users.updateUserAvatar, { storageId: file });

		expect(await stored(t, file)).toBe(true);
	});
});
