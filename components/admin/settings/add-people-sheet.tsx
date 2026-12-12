"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { parsePastedEmails } from "@/lib/people-access";
import { isUserRole } from "@/lib/types";

function people(count: number) {
	return count === 1 ? "1 person" : `${count} people`;
}

export function AddPeopleSheet({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const grantAccessToMany = useMutation(api.access.grantAccessToMany);
	const [text, setText] = useState("");
	const [role, setRole] = useState<"ADMIN" | "STUDENT">("STUDENT");
	const [isSaving, setIsSaving] = useState(false);

	const pasted = parsePastedEmails(text);
	const count = pasted.emails.length;

	const close = () => {
		setText("");
		setRole("STUDENT");
		onOpenChange(false);
	};

	const grant = async () => {
		setIsSaving(true);

		try {
			const result = await grantAccessToMany({ emails: pasted.emails, role });

			toast.success(`Granted access to ${people(result.granted.length)}`, {
				description:
					result.duplicates.length > 0
						? `Already listed: ${result.duplicates.join(", ")}`
						: undefined,
			});
			close();
		} catch (error) {
			toast.error(getConvexErrorMessage(error, "Could not grant access"));
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={(next) => {
				if (isSaving) return;

				if (next) onOpenChange(true);
				else close();
			}}
			title="Add people"
			footer={
				<Button className="w-full" disabled={isSaving || count === 0} onClick={() => void grant()}>
					{isSaving ? "Granting…" : `Grant access to ${count}`}
				</Button>
			}
		>
			<div className="space-y-5">
				<p className="text-sm text-muted-foreground">
					Approve emails before people sign in with Google. Paste as many as you like, separated by
					commas, spaces or new lines.
				</p>

				<div className="space-y-2">
					<Label htmlFor="bulk-emails">Emails</Label>
					<Textarea
						id="bulk-emails"
						rows={4}
						value={text}
						onChange={(event) => setText(event.target.value)}
						placeholder={"ana@bu.edu, ben@bu.edu\ncy@bu.edu"}
						className="text-base"
					/>
					<output className="block text-sm">
						{count === 1 ? "1 email to add" : `${count} emails to add`}
						{pasted.repeated.length > 0 && ` · ${pasted.repeated.length} repeated, added once`}
					</output>
					{pasted.invalid.length > 0 && (
						<p className="text-sm text-danger">Not an email: {pasted.invalid.join(", ")}</p>
					)}
				</div>

				<div className="space-y-2">
					<Label htmlFor="bulk-role">Role</Label>
					<Select
						value={role}
						onValueChange={(value) => {
							if (isUserRole(value)) setRole(value);
						}}
					>
						<SelectTrigger id="bulk-role" className="w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="STUDENT">Student</SelectItem>
							<SelectItem value="ADMIN">Administrator</SelectItem>
						</SelectContent>
					</Select>
				</div>
			</div>
		</ResponsiveSheet>
	);
}
