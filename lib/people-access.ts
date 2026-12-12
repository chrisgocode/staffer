export const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

const NAMED_ADDRESS = /[^,;\n<>]*<([^<>]*)>/g;

export function parsePastedEmails(text: string) {
	const entries = text.replace(NAMED_ADDRESS, " $1 ").split(/[\s,;]+/);

	const emails: string[] = [];
	const repeated: string[] = [];
	const invalid: string[] = [];

	for (const entry of entries) {
		const email = entry.trim().toLowerCase();

		if (!email) continue;

		if (!EMAIL_PATTERN.test(email)) invalid.push(entry.trim());
		else if (emails.includes(email)) repeated.push(email);
		else emails.push(email);
	}

	return { emails, repeated, invalid };
}

export function manageEventsUnavailableReason(grant: {
	role: "ADMIN" | "STUDENT";
	status: "ACTIVE" | "REVOKED";
	userId?: string;
}) {
	if (grant.role === "ADMIN") return "Administrators already manage events";

	if (grant.status === "REVOKED") return "Restore access to change this";

	if (!grant.userId) return "Available after their first sign-in";

	return null;
}
