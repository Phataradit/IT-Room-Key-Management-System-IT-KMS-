import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { authOptions } from "@/lib/auth/options";
import { LoginForm } from "./login-form";

export const instant = false;

function safeCallbackUrl(value: string | string[] | undefined) {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//") || candidate.includes("\\")) {
    return null;
  }
  return candidate;
}

export default async function LoginPage({
  searchParams,
}: PageProps<"/login">) {
  await connection();
  const query = await searchParams;
  const callbackUrl = safeCallbackUrl(query.callbackUrl);
  const session = await getServerSession(authOptions);
  if (session?.user) {
    if (session.user.mustChangePassword) {
      redirect("/account/change-password");
    }
    redirect(callbackUrl ?? (session.user.role === "ADMIN" ? "/admin/dashboard" : "/dashboard"));
  }

  const logoutStatus =
    query.logout === "success" ||
    query.logout === "error" ||
    query.logout === "verify-error"
      ? query.logout
      : null;

  const resetSuccess = query.reset === "success";

  return (
    <LoginForm
      logoutStatus={logoutStatus}
      resetSuccess={resetSuccess}
      callbackUrl={callbackUrl}
    />
  );
}
