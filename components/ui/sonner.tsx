"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme()

  const toasterTheme: ToasterProps["theme"] =
    theme === "light" || theme === "dark" ? theme : "system"

  const style: React.CSSProperties & Record<`--${string}`, string> = {
    "--normal-bg": "var(--surface)",
    "--normal-text": "var(--fg)",
    "--normal-border": "var(--line)",
    "--border-radius": "var(--radius)",
  }

  return (
    <Sonner
      theme={toasterTheme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={style}
      mobileOffset={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
      toastOptions={{ actionButtonStyle: { minHeight: 44, minWidth: 44 } }}
      {...props}
    />
  )
}

export { Toaster }
