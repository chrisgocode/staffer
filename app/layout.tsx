import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import type React from "react";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";
import { ConvexAuthNextjsServerProvider } from "@convex-dev/auth/nextjs/server";
import { Plus_Jakarta_Sans } from "next/font/google";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import { ThemeProvider } from "@/components/ThemeProvider";

const plusJakartaSans = Plus_Jakarta_Sans({
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
	variable: "--font-plus-jakarta",
});

export const metadata: Metadata = {
	title: "NC Staffing",
	description:
		"Manage event staffing, shift scheduling, and more soon to come!",
	icons: {
		icon: "/favicon.svg",
	},
};

export const viewport: Viewport = {
	viewportFit: "cover",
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
					<Analytics />
					<SpeedInsights />
				</body>
			</html>
		</ConvexAuthNextjsServerProvider>
	);
}
