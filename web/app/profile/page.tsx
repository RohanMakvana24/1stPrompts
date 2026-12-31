"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, ShieldCheck, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import SessionLoader from "@/components/SessionLoader";
import GoogleIcon from "@/components/GoogleIcon";
import UserAvatar from "@/components/UserAvatar";
import {
  api,
  API_URL,
  getApiErrorCode,
  getApiFieldErrors,
} from "@/lib/api";
import { oauthErrorMessage } from "@/lib/oauth";

const inputClass =
  "h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15 disabled:bg-[#F4F4F5]";
const primaryButtonClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0038FF] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] disabled:cursor-not-allowed disabled:opacity-60";
const cardClass =
  "rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-[0_8px_30px_-18px_rgba(9,9,11,0.08)] sm:p-6";

function firstError(errors: Record<string, string>, fallback: string): string {
  const value = Object.values(errors)[0];
  return value || fallback;
}

export default function ProfilePage() {
  const { account: a, authLoading, reloadAccount, showToast } = useApp();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>(
    {},
  );
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);

  const [actionBusy, setActionBusy] = useState("");
  const [reauthRequired, setReauthRequired] = useState(false);
  const [reauthPassword, setReauthPassword] = useState("");
  const [reauthBusy, setReauthBusy] = useState(false);
  const [reauthError, setReauthError] = useState("");

  const [disconnectOpen, setDisconnectOpen] = useState(false);

  const [showSetPassword, setShowSetPassword] = useState(false);
  const [setPassword, setSetPassword] = useState("");
  const [setConfirm, setSetConfirm] = useState("");
  const [showSetPasswordValue, setShowSetPasswordValue] = useState(false);
  const [setPasswordBusy, setSetPasswordBusy] = useState(false);
  const [setPasswordError, setSetPasswordError] = useState("");

  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changeConfirm, setChangeConfirm] = useState("");
  const [showChangeValues, setShowChangeValues] = useState(false);
  const [changePasswordBusy, setChangePasswordBusy] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState("");

  useEffect(() => {
    if (!a) return;
    queueMicrotask(() => {
      setName(a.name);
      setEmail(a.email);
      setBusinessName(a.business_name ?? "");
    });
  }, [a]);

  useEffect(() => {
    const restore = () => setActionBusy("");
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const error = params.get("oauth_error");
    if (!error) return;
    showToast(oauthErrorMessage(error), "error");
    params.delete("oauth_error");
    const query = params.toString();
    window.history.replaceState(
      {},
      "",
      window.location.pathname + (query ? "?" + query : ""),
    );
  }, [showToast]);

  if (authLoading) {
    return <SessionLoader label="Verifying session" />;
  }

  if (!a) {
    return (
      <main className="flex min-h-[calc(100vh-140px)] items-center justify-center px-4 py-12">
        <div className={`${cardClass} w-full max-w-[400px] text-center`}>
          <h1 className="text-[18px] font-bold text-[#09090B]">
            Sign in to view your profile
          </h1>
          <p className="mt-1 text-[13px] text-[#71717A]">
            Manage your details, password and connected accounts.
          </p>
          <Link
            href="/login"
            className={`${primaryButtonClass} mt-4 w-full`}
          >
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  const googleConnected = Boolean(a.google_linked);
  const passwordConfigured = Boolean(a.password_configured);
  const providerLabel =
    a.auth_provider_label ??
    (googleConnected
      ? passwordConfigured
        ? "Email + Google"
        : "Google"
      : "Email");

  async function handleProfileSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (profileBusy || !a) return;
    setProfileBusy(true);
    setProfileErrors({});
    try {
      const emailChanged = email.trim().toLowerCase() !== a.email.toLowerCase();
      await api.put("profile", {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        business_name: businessName.trim(),
      });
      await reloadAccount();
      showToast(
        emailChanged
          ? "Profile updated. Please verify your new email address."
          : "Profile updated successfully.",
        "success",
      );
    } catch (error) {
      const errors = getApiFieldErrors(error);
      setProfileErrors(errors);
      showToast(
        firstError(errors, (error as Error).message || "Could not save profile."),
        "error",
      );
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleAvatarSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (avatarBusy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("avatar");
    if (!(file instanceof File) || file.size === 0) {
      showToast("Choose an image to upload.", "error");
      return;
    }
    setAvatarBusy(true);
    try {
      await api.post("profile/avatar", undefined, { body: data });
      await reloadAccount();
      form.reset();
      showToast("Profile picture updated.", "success");
    } catch (error) {
      showToast(
        (error as Error).message || "Could not upload profile picture.",
        "error",
      );
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleResend() {
    if (resendBusy) return;
    setResendBusy(true);
    try {
      await api.post("auth/email/verification-notification");
      showToast("Verification email sent. Please check your inbox.", "success");
    } catch (error) {
      showToast(
        (error as Error).message ||
          "Could not send the verification email. Please try again shortly.",
        "error",
      );
    } finally {
      setResendBusy(false);
    }
  }

  function handleSensitiveError(error: unknown, fallback: string) {
    const code = getApiErrorCode(error);
    if (code === "REAUTH_REQUIRED") {
      setReauthRequired(true);
      showToast("Please confirm your identity to continue.", "info");
      return;
    }
    showToast((error as Error).message || fallback, "error");
  }

  async function handleReauthPassword() {
    if (reauthBusy) return;
    if (!reauthPassword) {
      setReauthError("Enter your current password to confirm your identity.");
      return;
    }
    setReauthBusy(true);
    setReauthError("");
    try {
      await api.post("auth/reauth", { password: reauthPassword });
      setReauthPassword("");
      setReauthRequired(false);
      showToast("Identity confirmed. You can try again now.", "success");
      await reloadAccount();
    } catch (error) {
      const errors = getApiFieldErrors(error);
      const message = firstError(
        errors,
        (error as Error).message || "Could not confirm your identity.",
      );
      setReauthError(message);
      showToast(message, "error");
    } finally {
      setReauthBusy(false);
    }
  }

  function handleGoogleVerification() {
    if (actionBusy) return;
    setActionBusy("verify-google");
    window.location.assign(API_URL + "/auth/google/reauth");
  }

  function handleConnectGoogle() {
    if (actionBusy) return;
    setActionBusy("connect-google");
    window.location.assign(API_URL + "/auth/google/connect");
  }

  async function handleDisconnectGoogle() {
    if (actionBusy) return;
    setActionBusy("disconnect-google");
    try {
      await api.post("auth/google/disconnect");
      setDisconnectOpen(false);
      await reloadAccount();
      showToast("Google account disconnected.", "success");
    } catch (error) {
      const code = getApiErrorCode(error);
      setDisconnectOpen(false);
      if (code === "LAST_LOGIN_METHOD") {
        showToast(
          (error as Error).message ||
            "Please set a password before disconnecting Google.",
          "error",
        );
      } else {
        handleSensitiveError(error, "Could not disconnect Google account.");
      }
    } finally {
      setActionBusy("");
    }
  }

  async function handleSetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (setPasswordBusy) return;
    setSetPasswordError("");
    if (setPassword.length < 8) {
      setSetPasswordError("Password must be at least 8 characters.");
      return;
    }
    if (setPassword !== setConfirm) {
      setSetPasswordError("Passwords do not match.");
      return;
    }
    setSetPasswordBusy(true);
    try {
      await api.post("profile/password/set", {
        password: setPassword,
        password_confirmation: setConfirm,
      });
      setSetPassword("");
      setSetConfirm("");
      setShowSetPassword(false);
      setShowSetPasswordValue(false);
      await reloadAccount();
      showToast(
        "Password set successfully. You can now sign in with your email and password.",
        "success",
      );
    } catch (error) {
      const code = getApiErrorCode(error);
      if (code === "REAUTH_REQUIRED") {
        setReauthRequired(true);
        showToast("Please confirm your identity to continue.", "info");
      } else {
        const errors = getApiFieldErrors(error);
        const message = firstError(
          errors,
          (error as Error).message || "Could not set your password.",
        );
        setSetPasswordError(message);
        showToast(message, "error");
      }
    } finally {
      setSetPasswordBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (changePasswordBusy) return;
    setChangePasswordError("");
    if (newPassword.length < 8) {
      setChangePasswordError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== changeConfirm) {
      setChangePasswordError("Passwords do not match.");
      return;
    }
    setChangePasswordBusy(true);
    try {
      await api.put("profile/password", {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: changeConfirm,
      });
      setCurrentPassword("");
      setNewPassword("");
      setChangeConfirm("");
      setShowChangePassword(false);
      setShowChangeValues(false);
      showToast("Password changed successfully.", "success");
    } catch (error) {
      const code = getApiErrorCode(error);
      if (code === "REAUTH_REQUIRED") {
        setReauthRequired(true);
        showToast("Please confirm your identity to continue.", "info");
      } else {
        const errors = getApiFieldErrors(error);
        const message = firstError(
          errors,
          (error as Error).message || "Could not change your password.",
        );
        setChangePasswordError(message);
        showToast(message, "error");
      }
    } finally {
      setChangePasswordBusy(false);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-3xl gap-5 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#09090B]">
            My profile
          </h1>
          <p className="mt-0.5 text-[13px] text-[#71717A]">
            Manage your account details, login methods and security.
          </p>
        </div>
        <span className="hidden rounded-full bg-[#EEF2FF] px-3 py-1 text-[12px] font-semibold text-[#0038FF] sm:inline-flex">
          {a.role}
        </span>
      </div>

      {reauthRequired && (
        <section
          className="rounded-2xl border border-[#F5E3B3] bg-[#FFFBF0] p-5 sm:p-6"
          aria-live="polite"
        >
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#85580A]" />
            <div className="flex-1">
              <h2 className="text-[15px] font-bold text-[#09090B]">
                Confirm your identity
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[#52525B]">
                This change needs a recent sign-in. Confirm with your password
                or verify with Google to continue.
              </p>
              {a.email_verified === false && (
                <p className="mt-1 text-[12px] text-[#85580A]">
                  Verify your email address first if the action is blocked.
                </p>
              )}
              {passwordConfigured && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    value={reauthPassword}
                    onChange={(e) => setReauthPassword(e.target.value)}
                    placeholder="Current password"
                    aria-label="Current password"
                    autoComplete="current-password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => void handleReauthPassword()}
                    disabled={reauthBusy}
                    className={primaryButtonClass}
                  >
                    {reauthBusy && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Confirm password
                  </button>
                </div>
              )}
              {googleConnected && (
                <button
                  type="button"
                  onClick={handleGoogleVerification}
                  disabled={Boolean(actionBusy)}
                  className={`${secondaryButtonClass} mt-3`}
                >
                  {actionBusy === "verify-google" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <GoogleIcon className="h-4 w-4" />
                  )}
                  Verify with Google
                </button>
              )}
              {reauthError && (
                <p role="alert" className="mt-2 text-[12px] text-red-600">
                  {reauthError}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      <section className={cardClass}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <UserAvatar name={a.name} src={a.avatar_url} size={80} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-bold text-[#09090B]">
              {a.name}
            </h2>
            <p className="truncate text-[13px] text-[#71717A]">{a.email}</p>
            <p className="mt-1 text-[12px] text-[#A1A1AA]">
              Signed in with {providerLabel}
              {a.last_login_at
                ? ` · Last login ${new Date(a.last_login_at).toLocaleString()}`
                : ""}
            </p>
            <form
              onSubmit={handleAvatarSubmit}
              className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <input
                type="file"
                name="avatar"
                required
                accept="image/png,image/jpeg,image/webp"
                aria-label="Upload profile picture"
                className="block w-full text-[12px] text-[#52525B] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F4F4F5] file:px-3 file:py-2 file:text-[12px] file:font-semibold file:text-[#09090B]"
              />
              <button
                type="submit"
                disabled={avatarBusy}
                className={secondaryButtonClass}
              >
                {avatarBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Upload avatar
              </button>
            </form>
          </div>
        </div>
        <p className="mt-3 text-[11.5px] text-[#A1A1AA]">
          Uploaded avatars appear before your Google profile photo.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-[16px] font-bold text-[#09090B]">
          Profile details
        </h2>
        <p className="mt-0.5 text-[12.5px] text-[#71717A]">
          Your name and business details stay the same when you sign in with
          Google.
        </p>
        <form onSubmit={handleProfileSubmit} className="mt-4 grid gap-3.5">
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#09090B]">
              Full name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
              aria-invalid={Boolean(profileErrors.name)}
              className={`mt-1 ${inputClass}`}
            />
            {profileErrors.name && (
              <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                {profileErrors.name}
              </p>
            )}
          </label>
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#09090B]">
              Email address
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              aria-invalid={Boolean(profileErrors.email)}
              className={`mt-1 ${inputClass}`}
            />
            {profileErrors.email && (
              <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                {profileErrors.email}
              </p>
            )}
          </label>
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#09090B]">
              Business name
            </span>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              autoComplete="organization"
              className={`mt-1 ${inputClass}`}
            />
            {profileErrors.business_name && (
              <p role="alert" className="mt-1 text-[11.5px] text-red-600">
                {profileErrors.business_name}
              </p>
            )}
          </label>
          <div>
            <button
              type="submit"
              disabled={profileBusy}
              className={primaryButtonClass}
            >
              {profileBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Save profile
            </button>
          </div>
        </form>
      </section>

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-[#09090B]">
              Connected accounts
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#71717A]">
              Choose how you sign in to 1stPrompt.
            </p>
          </div>
          <span className="rounded-full border border-[#E4E4E7] px-3 py-1 text-[11.5px] font-semibold text-[#52525B]">
            {providerLabel}
          </span>
        </div>

        <div className="mt-5 rounded-xl border border-[#E4E4E7] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E4E4E7] bg-white">
                <GoogleIcon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-[14px] font-bold text-[#09090B]">
                  Google
                </h3>
                <p className="mt-0.5 text-[12.5px] text-[#71717A]">
                  {googleConnected ? (
                    <>
                      Connected
                      {a.google_email || a.email ? (
                        <> · {a.google_email ?? a.email}</>
                      ) : null}
                    </>
                  ) : (
                    "Not connected"
                  )}
                </p>
              </div>
            </div>
            {googleConnected ? (
              <button
                type="button"
                onClick={() => setDisconnectOpen(true)}
                disabled={Boolean(actionBusy)}
                className={secondaryButtonClass}
              >
                Disconnect Google
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                disabled={Boolean(actionBusy)}
                className={secondaryButtonClass}
              >
                {actionBusy === "connect-google" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <GoogleIcon className="h-4 w-4" />
                )}
                Connect Google
              </button>
            )}
          </div>
          {!googleConnected && (
            <p className="mt-3 text-[11.5px] leading-relaxed text-[#A1A1AA]">
              You will choose a Google account and confirm the link. Your
              password keeps working.
            </p>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-[#E4E4E7] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-[14px] font-bold text-[#09090B]">
                Email &amp; password
              </h3>
              <p className="mt-1 text-[12.5px] text-[#71717A]">
                {a.email}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    a.email_verified
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {a.email_verified ? "Email verified" : "Email unverified"}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    passwordConfigured
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-[#F4F4F5] text-[#52525B]"
                  }`}
                >
                  {passwordConfigured
                    ? "Password configured"
                    : "Password not set"}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              {!a.email_verified && (
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  disabled={resendBusy}
                  className={secondaryButtonClass}
                >
                  {resendBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Resend verification
                </button>
              )}
              {passwordConfigured ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowChangePassword((v) => !v);
                    setShowSetPassword(false);
                    setChangePasswordError("");
                  }}
                  className={secondaryButtonClass}
                >
                  {showChangePassword ? "Cancel" : "Change Password"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowSetPassword((v) => !v);
                    setShowChangePassword(false);
                    setSetPasswordError("");
                  }}
                  className={primaryButtonClass}
                >
                  {showSetPassword ? "Cancel" : "Set Password"}
                </button>
              )}
            </div>
          </div>

          {!passwordConfigured && showSetPassword && (
            <form
              onSubmit={handleSetPassword}
              className="mt-4 grid gap-3 border-t border-[#E4E4E7] pt-4"
              noValidate
            >
              <p className="text-[12px] text-[#52525B]">
                Set a password so you can sign in without Google. Use at least
                8 characters.
              </p>
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  New password
                </span>
                <div className="relative mt-1">
                  <input
                    type={showSetPasswordValue ? "text" : "password"}
                    value={setPassword}
                    onChange={(e) => setSetPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSetPasswordValue((v) => !v)}
                    aria-label={
                      showSetPasswordValue ? "Hide password" : "Show password"
                    }
                    aria-pressed={showSetPasswordValue}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#71717A] hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
                  >
                    {showSetPasswordValue ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  Confirm password
                </span>
                <div className="relative mt-1">
                  <input
                    type={showSetPasswordValue ? "text" : "password"}
                    value={setConfirm}
                    onChange={(e) => setSetConfirm(e.target.value)}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSetPasswordValue((v) => !v)}
                    aria-label={
                      showSetPasswordValue ? "Hide password" : "Show password"
                    }
                    aria-pressed={showSetPasswordValue}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#71717A] hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
                  >
                    {showSetPasswordValue ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>
              {setPasswordError && (
                <p role="alert" className="text-[12px] text-red-600">
                  {setPasswordError}
                </p>
              )}
              <div>
                <button
                  type="submit"
                  disabled={setPasswordBusy}
                  className={primaryButtonClass}
                >
                  {setPasswordBusy && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Save Password
                </button>
              </div>
            </form>
          )}

          {passwordConfigured && showChangePassword && (
            <form
              onSubmit={handleChangePassword}
              className="mt-4 grid gap-3 border-t border-[#E4E4E7] pt-4"
              noValidate
            >
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  Current password
                </span>
                <input
                  type={showChangeValues ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className={`mt-1 ${inputClass}`}
                />
              </label>
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  New password
                </span>
                <input
                  type={showChangeValues ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#09090B]">
                  Confirm new password
                </span>
                <input
                  type={showChangeValues ? "text" : "password"}
                  value={changeConfirm}
                  onChange={(e) => setChangeConfirm(e.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={changePasswordBusy}
                  className={primaryButtonClass}
                >
                  {changePasswordBusy && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Update Password
                </button>
                <button
                  type="button"
                  onClick={() => setShowChangeValues((v) => !v)}
                  aria-pressed={showChangeValues}
                  className={secondaryButtonClass}
                >
                  {showChangeValues ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                  {showChangeValues ? "Hide passwords" : "Show passwords"}
                </button>
              </div>
              {changePasswordError && (
                <p role="alert" className="text-[12px] text-red-600">
                  {changePasswordError}
                </p>
              )}
            </form>
          )}

          {!passwordConfigured && googleConnected && (
            <p className="mt-3 rounded-lg border border-[#F5E3B3] bg-[#FFFBF0] px-3 py-2 text-[12px] text-[#85580A]">
              Please set a password before disconnecting Google.
            </p>
          )}
        </div>
      </section>

      {disconnectOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#09090B]/40 px-4"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDisconnectOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="disconnect-google-title"
            className="w-full max-w-[400px] rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="disconnect-google-title"
                className="text-[17px] font-bold text-[#09090B]"
              >
                Disconnect Google?
              </h2>
              <button
                type="button"
                onClick={() => setDisconnectOpen(false)}
                aria-label="Close dialog"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#52525B]">
              You will no longer be able to sign in with Google. You can still
              sign in with your email and password.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDisconnectOpen(false)}
                disabled={actionBusy === "disconnect-google"}
                className={secondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDisconnectGoogle()}
                disabled={actionBusy === "disconnect-google"}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {actionBusy === "disconnect-google" && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Disconnect Google
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
