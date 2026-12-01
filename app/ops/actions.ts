"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OPS_COOKIE } from "@/lib/ops-auth";
import { createOpsSession, OPS_SESSION_SECONDS, passwordMatches } from "@/lib/security";

export type LoginState = {
  error: string;
};

export async function login(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const password = process.env.OPS_PASSWORD ?? "";
  if (!password) {
    return { error: "Set OPS_PASSWORD in .env.local and restart the app to enable login." };
  }

  const candidate = formData.get("password");
  if (typeof candidate !== "string" || !passwordMatches(candidate, password)) {
    return { error: "Incorrect password. Please try again." };
  }

  try {
    (await cookies()).set(OPS_COOKIE, createOpsSession(password), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: OPS_SESSION_SECONDS,
    });
  } catch (err) {
    console.error("Failed to create ops session:", err);
    return { error: "Unable to sign in right now. Please try again." };
  }

  redirect("/ops");
}

export async function logout() {
  (await cookies()).delete(OPS_COOKIE);
  redirect("/ops/login");
}
