import type { Metadata } from "next";
import "antd/dist/reset.css";
import "./globals.css";
import { UiPreferencesProvider } from "@/components/providers/ui-preferences-provider";
import { buildInitPreferencesScript } from "@/lib/ui/preferences.mjs";

export const metadata: Metadata = {
  title: "IT-KMS | ระบบบริหารจัดการกุญแจห้อง",
  description: "ระบบบริหารจัดการห้องและการยืม-คืนกุญแจ วิทยาลัยพณิชยการธนบุรี",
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
        <UiPreferencesProvider>{children}</UiPreferencesProvider>
      </body>
    </html>
  );
}
