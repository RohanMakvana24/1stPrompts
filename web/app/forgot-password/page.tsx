"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { api, getApiFieldErrors } from "@/lib/api";
import { useApp } from "@/components/AppProvider";

type FieldErrors = Record<string, string>;

export default function Recovery() {
  const reset = usePathname() === "/reset-password";
  const router = useRouter();
  const { showToast } = useApp();

  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!reset) return;
    const q = new URLSearchParams(window.location.search);
    queueMicrotask(() => {
      setToken(q.get("token") ?? "");
      setEmail(q.get("email") ?? "");
    });
  }, [reset]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setMessage("");
    setErrorMsg("");
    setFieldErrors({});

    const errors: FieldErrors = {};
    const normalized = email.trim().toLowerCase();
    if (!normalized) errors.email = "Enter your email address.";
    if (reset) {
      if (!token) errors.token = "This reset link is invalid. Please request a new one.";
      if (!password) errors.password = "Enter a new password.";
      else if (password.length < 8) {
        errors.password = "Password must be at least 8 characters.";
      }
      if (confirmPassword !== password) {
        errors.password_confirmation = "Passwords do not match.";
      }
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      if (reset) {
        await api.post("auth/reset-password", {
          token,
          email: normalized,
          password,
          password_confirmation: confirmPassword,
        });
        router.replace("/login?reset=1");
        return;
      }

      const res = await api.post<{ message: string }>("auth/forgot-password", {
        email: normalized,
      });
      setMessage(
        res.message ||
          "If an account exists for that email, a password reset link has been sent.",
      );
      showToast(
        "If an account exists for that email, a password reset link has been sent.",
        "success",
      );
    } catch (err) {
      setFieldErrors(getApiFieldErrors(err));
      setErrorMsg((err as Error).message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-[calc(100vh-140px)] items-center justify-center bg-white px-4 py-12">
      <div className="w-full max-w-[400px] rounded-2xl border border-[#E4E4E7] bg-white p-7 shadow-[0_8px_30px_-16px_rgba(9,9,11,0.08)]">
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
            {reset ? "Reset your password" : "Forgot your password?"}
          </h1>
          <p className="mt-1 text-[13px] text-[#71717A]">
            {reset
              ? "Choose a new password for your account."
              : "Enter your email and we will send you a reset link."}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-3.5">
          {!reset ? (
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#09090B]">
                Email Address
              </span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourbusiness.com"
                aria-invalid={Boolean(fieldErrors.email)}
                className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
              />
              {fieldErrors.email && (
                <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                  {fieldErrors.email}
                </p>
              )}
            </label>
          ) : (
            <>
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  Email Address
                </span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.email)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] text-[#09090B] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                />
                {fieldErrors.email && (
                  <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                    {fieldErrors.email}
                  </p>
                )}
              </label>

              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  New Password
                </span>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    aria-invalid={Boolean(fieldErrors.password)}
                    className="h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 pr-10 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#71717A] hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                    {fieldErrors.password}
                  </p>
                )}
              </label>

              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  Confirm Password
                </span>
                <div className="relative mt-1">
                  <input
                    type={showConfirm ? "text" : "password"}
                    name="password_confirmation"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    aria-invalid={Boolean(fieldErrors.password_confirmation)}
                    className="h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 pr-10 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? "Hide password" : "Show password"}
                    aria-pressed={showConfirm}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#71717A] hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
                  >
                    {showConfirm ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password_confirmation && (
                  <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                    {fieldErrors.password_confirmation}
                  </p>
                )}
              </label>
            </>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700"
            >
              {errorMsg}
            </p>
          )}

          {message && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-800"
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{reset ? "Reset My Password" : "Send Reset Link"}</span>
          </button>

          <p className="text-center text-[12.5px]">
            <Link href="/login" className="font-semibold text-[#0038FF] hover:underline">
              Back to sign in
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}
