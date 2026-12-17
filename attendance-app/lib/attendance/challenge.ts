import { createHash, createHmac, randomBytes } from "node:crypto";

import { getEnv } from "../env";
import { CHECKIN_WINDOW_SECONDS } from "./policy";

const CHALLENGE_LIFETIME_MILLISECONDS = CHECKIN_WINDOW_SECONDS * 1_000;

export function createChallengeToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashChallengeToken(token: string): Buffer {
  if (/^[0-9]{4}$/.test(token)) {
    return createHmac("sha256",getEnv().NEXTAUTH_SECRET).update("attendance:pin:"+token).digest();
  }
  return createHash("sha256").update(token).digest();
}

export function challengeExpiresAt(now: Date, sessionDeadline: Date): Date {
  return new Date(
    Math.min(
      now.getTime() + CHALLENGE_LIFETIME_MILLISECONDS,
      sessionDeadline.getTime(),
    ),
  );
}
