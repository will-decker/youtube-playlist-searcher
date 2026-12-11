import { betterAuth } from "better-auth";
import { getPool } from "./db";
import { AppError } from "./errors";

export const YOUTUBE_READ_SCOPE =
  "https://www.googleapis.com/auth/youtube.readonly";
export const YOUTUBE_WRITE_SCOPE =
  "https://www.googleapis.com/auth/youtube";
const required = [
  "DATABASE_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
] as const;

export function missingConfiguration() {
  return required.filter((name) => !process.env[name]);
}

function createAuth() {
  if (missingConfiguration().length)
    throw new AppError(
      "setup",
      "Account connection is not configured yet.",
      503,
    );
  if (process.env.BETTER_AUTH_SECRET!.length < 32)
    throw new AppError(
      "setup",
      "The authentication secret must contain at least 32 characters.",
      503,
    );
  const baseURL = new URL(process.env.BETTER_AUTH_URL!).origin;
  return betterAuth({
    appName: "VidList Pro",
    baseURL,
    secret: process.env.BETTER_AUTH_SECRET!,
    database: getPool(),
    trustedOrigins: [baseURL],
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        scope: [YOUTUBE_READ_SCOPE],
        accessType: "offline",
        prompt: "select_account consent",
        includeGrantedScopes: false,
      },
    },
    account: {
      encryptOAuthTokens: true,
      storeStateStrategy: "database",
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
        allowDifferentEmails: false,
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 60 },
    advanced: {
      ipAddress: {
        ipAddressHeaders: [
          "x-vercel-forwarded-for",
          "x-real-ip",
          "x-forwarded-for",
        ],
      },
    },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return (instance ??= createAuth());
}

export async function requireUser(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session)
    throw new AppError(
      "unauthorized",
      "Connect your Google account to use your library.",
      401,
    );
  return session.user;
}

export function requireOrigin(request: Request) {
  if (!process.env.BETTER_AUTH_URL)
    throw new AppError(
      "setup",
      "Account connection is not configured yet.",
      503,
    );
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(process.env.BETTER_AUTH_URL!).origin) {
    throw new AppError(
      "origin",
      "This request must come from the library application.",
      403,
    );
  }
}
