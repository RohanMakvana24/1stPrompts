"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Chrome, Loader2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function LoginPage() {
  const [remember, setRemember] = useState(false);
  const router = useRouter();
  const { signInWithGoogle, signInWithPassword, signUpWithPassword } = useApp();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmationMsg, setConfirmationMsg] = useState("");

  useEffect(() => {
    queueMicrotask(() => {
      const q = new URLSearchParams(location.search);
      if (q.has("oauth_error"))
        setErrorMsg(q.get("oauth_error")!.replaceAll("_", " "));
      if (q.has("expired"))
        setErrorMsg("Your session expired. Please sign in again.");
    });
  }, []);
  const handleGoogleAuth = async () => {
    setErrorMsg("");
    setConfirmationMsg("");
    setGoogleLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      setErrorMsg(error);
      setGoogleLoading(false);
      return;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setConfirmationMsg("");

    if (!email.trim() || !password.trim()) {
      setErrorMsg("Please enter both email and password.");
      return;
    }

    setSubmitting(true);
    if (mode === "login") {
      const { error, admin } = await signInWithPassword(
        email.trim(),
        password,
        remember,
      );
      setSubmitting(false);
      if (error) {
        setErrorMsg(error);
        return;
      }
      router.replace(admin ? "/admin" : "/");
    } else {
      const { error, needsConfirmation } = await signUpWithPassword(
        email.trim(),
        password,
        name,
      );
      setSubmitting(false);
      if (error) {
        setErrorMsg(error);
        return;
      }
      if (needsConfirmation) {
        setConfirmationMsg(
          "Account created! Check your email to confirm your address before signing in.",
        );
        return;
      }
      router.replace("/");
    }
  };

  return (
    <main className="flex min-h-[calc(100vh-140px)] items-center justify-center bg-white px-4 py-12">
      <div className="w-full max-w-[400px] rounded-2xl border border-[#E4E4E7] bg-white p-7 shadow-[0_8px_30px_-16px_rgba(9,9,11,0.08)]">
        {/* Brand mark */}
        <div className="flex flex-col items-center text-center">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/aistudio/image_7c905294.png"
              alt="1stPrompt logo"
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 object-contain mix-blend-multiply"
              referrerPolicy="no-referrer"
            />
            <span className="font-sans text-[21px] font-bold leading-none tracking-[-0.04em] text-[#09090B]">
              1stPrompt
            </span>
          </Link>
          <h1 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-[#09090B]">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-1 text-[13px] text-[#71717A]">
            {mode === "login"
              ? "Sign in to access saved prompts and copy history."
              : "Start with 2 free verified AI prompt copies every day."}
          </p>
        </div>

        {/* Google OAuth Button */}
        <button
          type="button"
          disabled={googleLoading || submitting}
          onClick={handleGoogleAuth}
          className="mt-6 flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-[#E4E4E7] bg-white text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] disabled:opacity-60"
        >
          {googleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#71717A]" />
          ) : (
            <Chrome className="h-4 w-4 text-[#09090B]" />
          )}
          <span>Continue with Google</span>
        </button>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-[#E4E4E7]" />
          <span className="text-[11.5px] font-medium text-[#71717A]">
            or continue with email
          </span>
          <span className="h-px flex-1 bg-[#E4E4E7]" />
        </div>

        {/* Login / Create Account Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F4F4F5] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setErrorMsg("");
              setConfirmationMsg("");
            }}
            className={`h-8 rounded-md text-[12.5px] font-semibold transition-colors ${
              mode === "login"
                ? "bg-white text-[#09090B] shadow-sm"
                : "text-[#71717A] hover:text-[#09090B]"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setErrorMsg("");
              setConfirmationMsg("");
            }}
            className={`h-8 rounded-md text-[12.5px] font-semibold transition-colors ${
              mode === "signup"
                ? "bg-white text-[#09090B] shadow-sm"
                : "text-[#71717A] hover:text-[#09090B]"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {mode === "signup" && (
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#09090B]">
                Full Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Kulkarni"
                className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
              />
            </label>
          )}

          <label className="block">
            <span className="block text-[12px] font-semibold text-[#09090B]">
              Email Address
            </span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@yourbusiness.com"
              className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
            />
          </label>

          <label className="block">
            <span className="block text-[12px] font-semibold text-[#09090B]">
              Password
            </span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
            />
          </label>

          {errorMsg && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
              {errorMsg}
            </p>
          )}

          {confirmationMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-800">
              <Check className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{confirmationMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
          </button>
          {mode === "login" && (
            <div className="flex justify-between text-sm">
              <label>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />{" "}
                Remember me
              </label>
              <Link href="/forgot-password">Forgot password?</Link>
            </div>
          )}
        </form>

        <p className="mt-5 text-center text-[11.5px] text-[#71717A]">
          Secure sign-in with 1stPrompts
        </p>
      </div>
    </main>
  );
}
