import { useState } from "react";
import { getConvexErrorMessage } from "@/lib/convex-error";

export function useNameEditor(savedName: string, saveName: (name: string) => Promise<null>) {
	const [draft, setDraft] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const save = async () => {
		if (draft === null) return;

		setError(null);

		try {
			if (draft !== savedName) await saveName(draft);

			setDraft(null);
		} catch (cause) {
			console.error(cause);
			setError(getConvexErrorMessage(cause, "Couldn't save your name. Try again."));
		}
	};

	return {
		isEditing: draft !== null,
		value: draft ?? savedName,
		draft,
		error,
		start: () => setDraft(savedName),
		change: setDraft,
		save,
	};
}
