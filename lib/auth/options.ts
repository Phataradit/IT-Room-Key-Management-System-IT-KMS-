import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import {
  AUTH_AUDIT_ACTIONS,
  extractRequestMeta,
  recordAuthAuditEvent,
} from "@/lib/audit/auth-events";
import {
  getLoginDelayMs,
  recordLoginAttempt,
  sleep,
} from "@/lib/auth/login-delay";

const authSessionMaxAge = 30 * 24 * 60 * 60;

// Allow session cookies inside IDE embedded previews (cross-site localhost iframes) in dev only.
const devCookies: NextAuthOptions["cookies"] =
  process.env.NODE_ENV === "development"
    ? {
        sessionToken: {
          name: "next-auth.session-token",
          options: {
            httpOnly: true,
            sameSite: "none",
            path: "/",
            secure: true,
          },
        },
        callbackUrl: {
          name: "next-auth.callback-url",
          options: {
            sameSite: "none",
            path: "/",
            secure: true,
          },
        },
        csrfToken: {
          name: "next-auth.csrf-token",
          options: {
            httpOnly: true,
            sameSite: "none",
            path: "/",
            secure: true,
          },
        },
      }
    : undefined;

const credentialsSchema = z.object({
  username: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
});

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: authSessionMaxAge },
  ...(devCookies ? { cookies: devCookies } : {}),
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "Username or email",
      credentials: {
        username: { label: "Username or email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const { ipAddress, userAgent } = extractRequestMeta(req?.headers);

        // Step 1: Validate input
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          console.warn("[auth] Login rejected: invalid input format");
          await recordAuthAuditEvent({
            action: AUTH_AUDIT_ACTIONS.LOGIN_FAILED,
            newValue: { reason: "INVALID_INPUT" },
            ipAddress,
            userAgent,
          });
          return null;
        }

        const identifier = parsed.data.username.toLowerCase();

        const delayMs = await getLoginDelayMs(identifier, ipAddress);
        if (delayMs > 0) {
          await sleep(delayMs);
        }

        // Step 2: Look up user in database
        let user;
        try {
          user = await prisma.user.findFirst({
            where: {
              deletedAt: null,
              OR: [{ username: identifier }, { email: identifier }],
            },
          });
        } catch (error) {
          // Database connection or query failure — log the error category
          // without exposing connection string, host, or credentials
          const message =
            error instanceof Error ? error.message : String(error);
          const isConnectionError =
            message.includes("connect") ||
            message.includes("ECONNREFUSED") ||
            message.includes("ETIMEDOUT") ||
            message.includes("Can't reach database");
          if (isConnectionError) {
            console.error(
              "[auth] DATABASE CONNECTION ERROR during login. Check DATABASE_URL and network connectivity."
            );
          } else {
            console.error("[auth] DATABASE QUERY ERROR during login:", message);
          }
          await recordAuthAuditEvent({
            action: AUTH_AUDIT_ACTIONS.LOGIN_FAILED,
            newValue: { identifier, reason: "DATABASE_ERROR" },
            ipAddress,
            userAgent,
          });
          // Re-throw so NextAuth returns an error response (not just "wrong credentials")
          throw new Error("DatabaseError");
        }

        // Step 3: Check user existence
        if (!user) {
          console.warn("[auth] Login failed: account not found");
          await Promise.all([
            recordLoginAttempt({ identifier, ipAddress, success: false }),
            recordAuthAuditEvent({
              action: AUTH_AUDIT_ACTIONS.LOGIN_FAILED,
              newValue: { identifier, reason: "NOT_FOUND" },
              ipAddress,
              userAgent,
            }),
          ]);
          throw new Error("AccountNotFound");
        }

        // Step 4: Check account status
        if (user.status !== "ACTIVE") {
          console.warn(`[auth] Login failed: account status "${user.status}"`);
          const isSuspended = user.status === "SUSPENDED";
          await Promise.all([
            recordLoginAttempt({ identifier, ipAddress, success: false }),
            recordAuthAuditEvent({
              action: AUTH_AUDIT_ACTIONS.LOGIN_FAILED,
              userId: user.id,
              entityId: user.id,
              newValue: {
                identifier,
                reason: isSuspended ? "SUSPENDED" : "INACTIVE",
              },
              ipAddress,
              userAgent,
            }),
          ]);
          throw new Error(isSuspended ? "AccountSuspended" : "AccountInactive");
        }

        // Step 5: Verify password
        let passwordMatch = false;
        try {
          passwordMatch = await bcrypt.compare(
            parsed.data.password,
            user.passwordHash
          );
        } catch (error) {
          console.error(
            "[auth] Password verification error (possible hash format issue):",
            error instanceof Error ? error.message : String(error)
          );
          await Promise.all([
            recordLoginAttempt({ identifier, ipAddress, success: false }),
            recordAuthAuditEvent({
              action: AUTH_AUDIT_ACTIONS.LOGIN_FAILED,
              userId: user.id,
              entityId: user.id,
              newValue: { identifier, reason: "INVALID_PASSWORD" },
              ipAddress,
              userAgent,
            }),
          ]);
          throw new Error("InvalidPassword");
        }

        if (!passwordMatch) {
          console.warn("[auth] Login failed: invalid password");
          await Promise.all([
            recordLoginAttempt({ identifier, ipAddress, success: false }),
            recordAuthAuditEvent({
              action: AUTH_AUDIT_ACTIONS.LOGIN_FAILED,
              userId: user.id,
              entityId: user.id,
              newValue: { identifier, reason: "INVALID_PASSWORD" },
              ipAddress,
              userAgent,
            }),
          ]);
          throw new Error("InvalidPassword");
        }

        // Step 6: Update last login timestamp
        try {
          await prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() },
          });
        } catch (error) {
          // Non-critical: log but don't block login
          console.error(
            "[auth] Failed to update lastLoginAt:",
            error instanceof Error ? error.message : String(error)
          );
        }

        await Promise.all([
          recordLoginAttempt({ identifier, ipAddress, success: true }),
          recordAuthAuditEvent({
            action: AUTH_AUDIT_ACTIONS.LOGIN_SUCCESS,
            userId: user.id,
            entityId: user.id,
            newValue: { role: user.role },
            ipAddress,
            userAgent,
          }),
        ]);

        console.info(`[auth] Login successful (role: ${user.role})`);

        return {
          id: user.id,
          name: `${user.firstName} ${user.lastName}`,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const sessionId = randomUUID();
        await prisma.authSession.create({
          data: {
            id: sessionId,
            userId: user.id,
            expiresAt: new Date(Date.now() + authSessionMaxAge * 1000),
          },
        });
        token.id = user.id;
        token.role = user.role;
        token.sid = sessionId;
      }
      return token;
    },
    async session({ session, token }) {
      if (!session.user) return session;

      const sessionId = typeof token.sid === "string" ? token.sid : null;
      const userId = typeof token.id === "string" ? token.id : null;
      if (!sessionId || !userId) {
        session.user = undefined;
        return session;
      }

      const activeSession = await prisma.authSession.findFirst({
        where: {
          id: sessionId,
          userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { is: { status: "ACTIVE", deletedAt: null } },
        },
        select: {
          id: true,
          user: {
            select: {
              mustChangePassword: true,
            },
          },
        },
      });
      if (!activeSession) {
        session.user = undefined;
        return session;
      }

      session.user.id = userId;
      session.user.role = token.role;
      session.user.sessionId = sessionId;
      session.user.mustChangePassword = activeSession.user.mustChangePassword;
      return session;
    },
  },
};
