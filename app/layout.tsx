import type { Metadata, Viewport } from "next";
import "antd/dist/reset.css";
import "./globals.css";
import { PwaRegistrar } from "@/components/providers/pwa-registrar";
import { UiPreferencesProvider } from "@/components/providers/ui-preferences-provider";
import { buildInitPreferencesScript } from "@/lib/ui/preferences.mjs";

export const metadata: Metadata = {
  title: "IT-KMS | ระบบบริหารจัดการกุญแจห้อง",
  description: "ระบบบริหารจัดการห้องและการยืม-คืนกุญแจ วิทยาลัยพณิชยการธนบุรี",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "IT-KMS",
  },
};

export const viewport: Viewport = {
  themeColor: "#1c3552",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: buildInitPreferencesScript() }}
        />
      </head>
      <body className="min-h-full">
        <PwaRegistrar />
        <UiPreferencesProvider>{children}</UiPreferencesProvider>
      </body>
    </html>
  );
}
