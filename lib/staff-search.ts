import Fuse from "fuse.js";

export function createStaffSearch<T extends { name: string }>(staff: T[]) {
	const index = new Fuse(staff, {
		keys: ["name"],
		ignoreLocation: true,
		ignoreDiacritics: true,
		threshold: 0.35,
	});

	return (query: string) => {
		const term = query.trim();

		if (!term) return staff;

		return index.search(term).map(({ item }) => item);
	};
}
