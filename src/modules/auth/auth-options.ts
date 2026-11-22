import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { writeAuthenticationAudit } from "@/modules/auth/audit";
import { authenticateCredentials } from "@/modules/auth/credentials";
import { sessionMaxAgeSeconds, shouldUseSecureAuthCookies } from "@/modules/auth/policy";

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  useSecureCookies: shouldUseSecureAuthCookies({
    nodeEnv: process.env.NODE_ENV,
    nextAuthUrl: process.env.NEXTAUTH_URL,
    qaHttpCookieException: process.env.CTIS_QA_HTTP_COOKIE_EXCEPTION,
  }),
  session: {
    strategy: "jwt",
    maxAge: sessionMaxAgeSeconds,
  },
  jwt: {
    maxAge: sessionMaxAgeSeconds,
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "CTIS account",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Kata sandi", type: "password" },
      },
      authorize: async (credentials) =>
        authenticateCredentials(credentials?.email, credentials?.password),
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub && typeof token.sessionVersion === "number") {
        session.user.id = token.sub;
        session.user.sessionVersion = token.sessionVersion;
      }
      return session;
    },
  },
  events: {
    async signOut({ token }) {
      if (token?.sub) {
        await writeAuthenticationAudit("auth.logout", token.sub, token.sub);
      }
    },
  },
  logger: {
    error(code, metadata) {
      const error =
        metadata instanceof Error
          ? metadata
          : metadata?.error instanceof Error
            ? metadata.error
            : undefined;
      console.error("Auth.js error.", {
        code,
        errorName: error?.name,
      });
    },
    warn(code) {
      console.warn("Auth.js warning.", { code });
    },
    debug(code) {
      console.debug("Auth.js debug.", { code });
    },
  },
};
