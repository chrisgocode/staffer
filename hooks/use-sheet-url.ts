"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { z } from "zod";

const entry = z.object({ sheet: z.string() });

function sheetEntry(key: string) {
	return entry.safeParse(window.history.state).data?.sheet === key;
}

function prepareDeepLink(key: string, value: string | null) {
	const original = new URL(window.location.href);

	if (value === null || original.searchParams.get(key) !== value || sheetEntry(key)) return;

	const base = new URL(original);

	base.searchParams.delete(key);
	window.history.replaceState(null, "", base);
	window.history.pushState({ sheet: key }, "", original);
}

export function useSheetUrl(key: string) {
	const value = useSearchParams().get(key);

	useEffect(() => prepareDeepLink(key, value), [key, value]);

	function openSheet(id: string) {
		const url = new URL(window.location.href);

		url.searchParams.set(key, id);
		window.history.pushState({ sheet: key }, "", url);
	}

	function closeSheet() {
		if (sheetEntry(key) && new URL(window.location.href).searchParams.get(key) === value)
			window.history.back();
	}

	return { value, openSheet, closeSheet };
}
