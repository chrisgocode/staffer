import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import type React from "react";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";
import { ConvexAuthNextjsServerProvider } from "@convex-dev/auth/nextjs/server";
import { Plus_Jakarta_Sans } from "next/font/google";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import { NewVersionNotice } from "@/components/new-version-notice";
import { ThemeProvider } from "@/components/ThemeProvider";
import themeColors from "@/lib/theme-colors.json";

const plusJakartaSans = Plus_Jakarta_Sans({
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
	variable: "--font-plus-jakarta",
});

export const metadata: Metadata = {
	title: "NC Staffer",
	applicationName: "NC Staffer",
	description:
		"Manage event staffing, shift scheduling, and more soon to come!",
	manifest: "/manifest.webmanifest",
	icons: {
		icon: "/favicon.svg",
		apple: "/icons/apple-touch-icon.png",
	},
	appleWebApp: {
		capable: true,
		title: "NC Staffer",
	},
};

export const viewport: Viewport = {
	viewportFit: "cover",
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: themeColors.light },
		{ media: "(prefers-color-scheme: dark)", color: themeColors.dark },
	],
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<ConvexAuthNextjsServerProvider>
			<html lang="en" suppressHydrationWarning>
				<body
					className={`${plusJakartaSans.variable} font-sans antialiased`}
				>
					<ConvexClientProvider>
						<ThemeProvider
							attribute="class"
							defaultTheme="system"
							enableSystem
							disableTransitionOnChange
						>
							{children}
						</ThemeProvider>
					</ConvexClientProvider>
					<Toaster />
					{process.env.NEXT_PUBLIC_APP_VERSION && (
						<NewVersionNotice currentVersion={process.env.NEXT_PUBLIC_APP_VERSION} />
					)}
					<Analytics />
					<SpeedInsights />
				</body>
			</html>
		</ConvexAuthNextjsServerProvider>
	);
}
