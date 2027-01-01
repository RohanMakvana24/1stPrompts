"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import GoogleIcon from "@/components/GoogleIcon";
import { api, getApiErrorCode } from "@/lib/api";
import { oauthErrorMessage } from "@/lib/oauth";

type FieldErrors = Record<string, string>;

const normalizeEmail = (value: string) => value.trim().toLowerCase();
const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const resendKey = (email: string) =>
  "1stprompt_verification_resend_until:" + normalizeEmail(email);

export default function LoginPage() {
  const [remember, setRemember] = useState(false);
  const router = useRouter();
  const {
    authLoading,
    signInWithGoogle,
    signInWithPassword,
    signUpWithPassword,
    reloadAccount,
    showToast,
  } = useApp();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [needsVerification, setNeedsVerification] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState("");
  const [pendingGoogleLink, setPendingGoogleLink] = useState<{
    email: string;
  } | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState(false);
  const [autoConfirm, setAutoConfirm] = useState(false);
  const [processingAuto, setProcessingAuto] = useState(false);
  const [queryReady, setQueryReady] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendUntil, setResendUntil] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const processedQuery = useRef(false);
  const autoStarted = useRef(false);
  const googleNavigating = useRef(false);

  const clearTransientQuery = useCallback(() => {
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const describeVerificationCode = useCallback(
    (code?: string, fallback?: string) => {
      switch (code) {
        case "VERIFICATION_LINK_EXPIRED":
          showToast(
            "This verification link has expired. Please request a new one.",
            "error",
          );
          setNeedsVerification(true);
          break;
        case "INVALID_VERIFICATION_LINK":
          showToast(
            "This verification link is invalid. Please request a new one.",
            "error",
          );
          setNeedsVerification(true);
          break;
        case "EMAIL_ALREADY_VERIFIED":
          showToast(
            "This email address is already verified. Please sign in.",
            "info",
          );
          break;
        case "ACCOUNT_CONFLICT":
          showToast(
            "Another account is already signed in. Sign out first, then open the link again.",
            "info",
          );
          break;
        case "ACCOUNT_INACTIVE":
          showToast("This account has been deactivated.", "error");
          break;
        default:
          showToast(
            fallback || "Could not verify your email. Please try again.",
            "error",
          );
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (processedQuery.current) return;
    processedQuery.current = true;
    const q = new URLSearchParams(window.location.search);
    const verification = q.get("verification");

    queueMicrotask(() => {
      if (verification === "confirm") {
        const auto = q.get("auto") === "1";
        setPendingConfirm(true);
        setAutoConfirm(auto);
        setProcessingAuto(auto);
      } else if (verification === "expired") {
        describeVerificationCode("VERIFICATION_LINK_EXPIRED");
        clearTransientQuery();
      } else if (verification === "invalid") {
        describeVerificationCode("INVALID_VERIFICATION_LINK");
        clearTransientQuery();
      } else if (verification === "already_verified") {
        describeVerificationCode("EMAIL_ALREADY_VERIFIED");
        clearTransientQuery();
      } else if (verification === "inactive") {
        describeVerificationCode("ACCOUNT_INACTIVE");
        clearTransientQuery();
      } else if (verification === "account_conflict") {
        describeVerificationCode("ACCOUNT_CONFLICT");
        clearTransientQuery();
      }

      if (q.get("oauth") === "link_required") {
        setNoticeMsg(
          "An account with this Google email already exists. Sign in with your password to link Google.",
        );
        if (verification !== "confirm") clearTransientQuery();
      }

      if (q.get("reset") === "1") {
        showToast("Your password has been reset. You can now sign in.", "success");
        if (verification !== "confirm") clearTransientQuery();
      }
      if (q.has("oauth_error")) {
        const message = oauthErrorMessage(q.get("oauth_error"));
        setErrorMsg(message);
        showToast(message, "error");
        if (verification !== "confirm") clearTransientQuery();
      }
      if (q.has("expired")) {
        setErrorMsg("Your session expired. Please sign in again.");
        if (verification !== "confirm") clearTransientQuery();
      }
      setQueryReady(true);
    });
  }, [clearTransientQuery, describeVerificationCode, showToast]);

  // Restore the resend cooldown for the current email across refreshes.
  useEffect(() => {
    const normalized = normalizeEmail(email);
    if (!normalized) {
      queueMicrotask(() => {
        setCooldown(0);
        setResendUntil(0);
      });
      return;
    }
    let until = 0;
    try {
      until = Number(window.localStorage.getItem(resendKey(normalized)) || 0);
    } catch {
      until = 0;
    }
    if (until > Date.now()) {
      queueMicrotask(() => {
        setResendUntil(until);
        setCooldown(Math.ceil((until - Date.now()) / 1000));
      });
    } else {
      queueMicrotask(() => {
        setResendUntil(0);
        setCooldown(0);
      });
    }
  }, [email]);

  useEffect(() => {
    if (!resendUntil) return;
    const key = resendKey(email);
    const tick = () => {
      const left = Math.ceil((resendUntil - Date.now()) / 1000);
      if (left <= 0) {
        setCooldown(0);
        setResendUntil(0);
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Ignore storage errors.
        }
      } else {
        setCooldown(left);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [resendUntil, email]);

  // Restore the button when the browser restores the page from bfcache
  // after the customer navigates back from Google.
  useEffect(() => {
    const restore = () => {
      googleNavigating.current = false;
      setGoogleLoading(false);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  const handleGoogleAuth = async () => {
    if (googleLoading || googleNavigating.current) return;
    setErrorMsg("");
    setNoticeMsg("");
    googleNavigating.current = true;
    setGoogleLoading(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        setErrorMsg(error);
        setGoogleLoading(false);
        googleNavigating.current = false;
      }
    } catch (error) {
      setErrorMsg(
        (error as Error).message || oauthErrorMessage("google_failed"),
      );
      setGoogleLoading(false);
      googleNavigating.current = false;
    }
  };

  const confirmGoogleLink = async () => {
    if (linkBusy) return;
    setLinkBusy(true);
    try {
      await api.post("auth/google/link/confirm");
      await reloadAccount();
      setPendingGoogleLink(null);
      showToast("Google account connected.", "success");
      router.replace("/");
    } catch (e) {
      const code = getApiErrorCode(e);
      showToast(
        code === "REAUTH_REQUIRED"
          ? "Please sign in again before linking Google."
          : (e as Error).message || oauthErrorMessage(code),
        "error",
      );
    } finally {
      setLinkBusy(false);
    }
  };

  const cancelGoogleLink = async () => {
    if (linkBusy) return;
    setLinkBusy(true);
    try {
      await api.post("auth/google/link/cancel");
    } catch {
      // The request can expire; continue to the homepage either way.
    } finally {
      setLinkBusy(false);
      setPendingGoogleLink(null);
      router.replace("/");
    }
  };

  const confirmVerification = useCallback(
    async (mode: "auto" | "manual") => {
      if (verifying) return;
      setVerifying(true);
      try {
        const res = await api.post<{
          success: boolean;
          message: string;
          auto_login: boolean;
        }>("auth/email/verify/" + mode);
        if (res.auto_login !== false) {
          await reloadAccount();
          showToast("Email verified successfully. Welcome to 1stPrompt!", "success");
          clearTransientQuery();
          setPendingConfirm(false);
          setAutoConfirm(false);
          router.replace("/");
        } else {
          showToast(
            res.message || "Email verified successfully. Please sign in.",
            "success",
          );
          setPendingConfirm(false);
          setAutoConfirm(false);
          setProcessingAuto(false);
          clearTransientQuery();
          setMode("login");
        }
      } catch (e) {
        const code = getApiErrorCode(e);
        if (code === "AUTO_CONFIRM_NOT_ALLOWED") {
          // The server rejected automatic mode. Keep the staged state and show
          // the manual confirmation option for this browser.
          if (typeof window !== "undefined") {
            window.history.replaceState(
              {},
              "",
              window.location.pathname + "?verification=confirm",
            );
          }
          setPendingConfirm(true);
          setAutoConfirm(false);
          setProcessingAuto(false);
          return;
        }
        describeVerificationCode(code, (e as Error).message);
        setPendingConfirm(false);
        setAutoConfirm(false);
        setProcessingAuto(false);
        clearTransientQuery();
      } finally {
        setVerifying(false);
      }
    },
    [
      verifying,
      reloadAccount,
      showToast,
      clearTransientQuery,
      router,
      describeVerificationCode,
    ],
  );

  // Same-browser verification: ask the dedicated automatic endpoint. The
  // server revalidates the signup session binding before consuming anything.
  useEffect(() => {
    if (!autoConfirm || autoStarted.current) return;
    autoStarted.current = true;
    void confirmVerification("auto");
  }, [autoConfirm, confirmVerification]);

  const handleResend = async () => {
    const normalized = normalizeEmail(email);
    if (!isValidEmail(normalized)) {
      setFieldErrors((prev) => ({
        ...prev,
        email: "Enter your email address to resend the verification email.",
      }));
      return;
    }
    if (resendBusy || cooldown > 0) return;
    setResendBusy(true);
    setErrorMsg("");
    try {
      await api.post("auth/email/resend-verification", { email: normalized });
      const until = Date.now() + 60_000;
      try {
        window.localStorage.setItem(resendKey(normalized), String(until));
      } catch {
        // Ignore storage errors.
      }
      setResendUntil(until);
      setCooldown(60);
      setNeedsVerification(true);
      showToast("Verification email sent. Please check your inbox.", "success");
    } catch (e) {
      showToast(
        (e as Error).message ||
          "Could not send the verification email. Please try again shortly.",
        "error",
      );
    } finally {
      setResendBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || authLoading) return;
    setErrorMsg("");
    setFieldErrors({});

    const errors: FieldErrors = {};
    const normalized = normalizeEmail(email);

    if (!isValidEmail(normalized)) {
      errors.email = "Enter a valid email address.";
    }

    if (mode === "signup") {
      if (!name.trim()) errors.name = "Enter your full name.";
      if (!password) errors.password = "Enter a password.";
      else if (password.length < 8) {
        errors.password = "Password must be at least 8 characters.";
      }
      if (!confirmPassword) {
        errors.password_confirmation = "Confirm your password.";
      } else if (confirmPassword !== password) {
        errors.password_confirmation = "Passwords do not match.";
      }
    } else if (!password) {
      errors.password = "Enter your password.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);

    if (mode === "login") {
      const result = await signInWithPassword(normalized, password, remember);
      setSubmitting(false);
      if (result.error) {
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        setErrorMsg(result.error);
        if (result.code === "EMAIL_NOT_VERIFIED") {
          setNeedsVerification(true);
          showToast("Please verify your email before signing in.", "error");
        } else if (result.code === "ACCOUNT_INACTIVE") {
          showToast(result.error, "error");
        }
        return;
      }
      if (result.googleLinkPending) {
        setPendingGoogleLink(result.googleLinkPending);
        setNoticeMsg("");
        setErrorMsg("");
        await reloadAccount();
        return;
      }
      router.replace(result.admin ? "/admin" : "/");
    } else {
      const result = await signUpWithPassword(
        normalized,
        password,
        name.trim(),
        confirmPassword,
      );
      setSubmitting(false);
      if (result.error) {
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        setErrorMsg(result.error);
        return;
      }
      // Switch to the existing login form. Never authenticate on signup.
      setMode("login");
      setName("");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirm(false);
      setNeedsVerification(!result.verificationEmailSent);
      setErrorMsg("");
      setFieldErrors({});
      clearTransientQuery();
      if (!result.verificationEmailSent) {
        showToast(
          "Account created, but we couldn't send the email. Select Resend Verification Email to try again.",
          "error",
        );
        return;
      }
      showToast(
        "Account created successfully. Please check your email to verify your account.",
        "success",
      );
    }
  };

  const switchMode = (next: "login" | "signup") => {
    setMode(next);
    setErrorMsg("");
    setFieldErrors({});
  };

  if (!queryReady) {
    return (
      <main
        className="min-h-[calc(100vh-140px)] bg-white"
        aria-hidden="true"
      />
    );
  }

  if (processingAuto) {
    return (
      <main className="flex min-h-[calc(100vh-140px)] items-center justify-center bg-white px-4 py-12">
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center gap-3 text-center"
        >
          <Loader2 className="h-6 w-6 animate-spin text-[#0038FF]" />
          <p className="text-[13.5px] font-semibold text-[#09090B]">
            Verifying your account...
          </p>
        </div>
      </main>
    );
  }

  if (pendingGoogleLink) {
    return (
      <main className="flex min-h-[calc(100vh-140px)] items-center justify-center bg-white px-4 py-12">
        <div className="w-full max-w-[400px] rounded-2xl border border-[#E4E4E7] bg-white p-7 shadow-[0_8px_30px_-16px_rgba(9,9,11,0.08)]">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E4E4E7] bg-white">
              <GoogleIcon className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-[18px] font-bold tracking-[-0.02em] text-[#09090B]">
                Link your Google account?
              </h1>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[#52525B]">
                Link <strong>{pendingGoogleLink.email}</strong> to your
                1stPrompt account. After linking, you can sign in with either
                Google or your password.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void confirmGoogleLink()}
              disabled={linkBusy}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {linkBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Link Google Account
            </button>
            <button
              type="button"
              onClick={() => void cancelGoogleLink()}
              disabled={linkBusy}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] disabled:opacity-60"
            >
              Not now
            </button>
          </div>
          <p className="mt-3 text-center text-[11.5px] text-[#71717A]">
            Your password still works after linking.
          </p>
        </div>
      </main>
    );
  }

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

        {/* Browser-mediated email verification confirmation */}
        {pendingConfirm && !autoConfirm && (
          <div className="mt-6 rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-4 text-center">
            <h2 className="text-[15px] font-bold text-[#09090B]">
              Confirm your email
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#52525B]">
              Click the button below to verify your email address and sign in.
            </p>
            <button
              type="button"
              onClick={() => void confirmVerification("manual")}
              disabled={verifying}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {verifying && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Verify My Email</span>
            </button>
          </div>
        )}

        {noticeMsg && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-[#DCE6FF] bg-[#F5F8FF] px-3 py-2 text-[12.5px] text-[#1D3FA8]"
          >
            {noticeMsg}
          </p>
        )}

        {/* Google OAuth Button */}
        <button
          type="button"
          disabled={googleLoading || submitting}
          aria-busy={googleLoading}
          onClick={handleGoogleAuth}
          className="mt-6 flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-[#E4E4E7] bg-white text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] disabled:opacity-60"
        >
          {googleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#71717A]" />
          ) : (
            <GoogleIcon className="h-4 w-4" />
          )}
          <span>
            {googleLoading ? "Connecting to Google..." : "Continue with Google"}
          </span>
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
            onClick={() => switchMode("login")}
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
            onClick={() => switchMode("signup")}
            className={`h-8 rounded-md text-[12.5px] font-semibold transition-colors ${
              mode === "signup"
                ? "bg-white text-[#09090B] shadow-sm"
                : "text-[#71717A] hover:text-[#09090B]"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          {mode === "signup" && (
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#09090B]">
                Full Name
              </span>
              <input
                type="text"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Kulkarni"
                aria-invalid={Boolean(fieldErrors.name)}
                className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
              />
              {fieldErrors.name && (
                <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                  {fieldErrors.name}
                </p>
              )}
            </label>
          )}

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

          <label className="block">
            <span className="block text-[12px] font-semibold text-[#09090B]">
              Password
            </span>
            <div className="relative mt-1">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                minLength={mode === "signup" ? 8 : undefined}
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

          {mode === "signup" && (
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
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700"
            >
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={authLoading || submitting || googleLoading}
            className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
          </button>

          {mode === "login" && (
            <>
              <div className="flex items-center justify-between text-[12.5px] text-[#52525B]">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0038FF]"
                  />
                  Remember me
                </label>
                <Link
                  href="/forgot-password"
                  className="font-semibold text-[#0038FF] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              <div className="flex flex-col items-center gap-1 pt-1 text-center">
                {needsVerification && (
                  <p className="text-[11.5px] text-[#71717A]">
                    Need a new verification link? Use the resend button below.
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendBusy || cooldown > 0}
                  className="text-[12px] font-semibold text-[#0038FF] hover:underline disabled:cursor-not-allowed disabled:text-[#A1A1AA] disabled:no-underline"
                >
                  {resendBusy
                    ? "Sending..."
                    : cooldown > 0
                      ? `Resend verification email (${cooldown}s)`
                      : "Resend Verification Email"}
                </button>
              </div>
            </>
          )}
        </form>

        <p className="mt-5 text-center text-[11.5px] text-[#71717A]">
          Secure sign-in with 1stPrompts
        </p>
      </div>
    </main>
  );
}
