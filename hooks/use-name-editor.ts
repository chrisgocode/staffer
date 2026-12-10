import { useState } from "react";

export function useNameEditor(savedName: string) {
	const [draft, setDraft] = useState<string | null>(null);

	return {
		isEditing: draft !== null,
		value: draft ?? savedName,
		draft,
		start: () => setDraft(savedName),
		change: setDraft,
		stop: () => setDraft(null),
	};
}
