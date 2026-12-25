link_deps
cat >> e2e/signed-out.spec.ts <<'SPEC'

test("a signed-out visitor to the schedule page is sent to sign-in", async ({
	page,
}) => {
	await page.goto("/student/schedule");

	await expect(page).toHaveURL("/");
});
SPEC
