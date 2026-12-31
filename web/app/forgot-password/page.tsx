"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
export default function Recovery() {
  const reset = usePathname() === "/reset-password";
  const [message, set] = useState("");
  return (
    <form
      className="mx-auto my-20 grid w-full max-w-md gap-4 p-6 [&_input]:rounded-lg [&_input]:border [&_input]:p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        try {
          await api.post(
            reset ? "auth/reset-password" : "auth/forgot-password",
            reset
              ? {
                  ...data,
                  ...Object.fromEntries(new URLSearchParams(location.search)),
                }
              : data,
          );
          set(
            reset
              ? "Password changed. Please sign in."
              : "Check your email for a reset link.",
          );
        } catch (e) {
          set((e as Error).message);
        }
      }}
    >
      <h1 className="text-2xl font-bold">Password recovery</h1>
      {reset ? (
        <>
          <input
            required
            name="password"
            type="password"
            placeholder="New password"
          />
          <input
            required
            name="password_confirmation"
            type="password"
            placeholder="Confirm password"
          />
        </>
      ) : (
        <input required name="email" type="email" placeholder="Email address" />
      )}
      <button className="rounded-lg bg-indigo-600 p-3 text-white">
        {reset ? "Reset password" : "Send reset link"}
      </button>
      <p role="status">{message}</p>
      <Link href="/login">Back to sign in</Link>
    </form>
  );
}
