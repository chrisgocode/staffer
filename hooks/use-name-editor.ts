import { useState } from "react";

/**
 * The draft is the whole state: `null` means the name is showing, a string
 * means it is being edited. Starting an edit begins from the saved name.
 */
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
