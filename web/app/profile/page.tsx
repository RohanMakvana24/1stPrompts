"use client";
import Image from "next/image";
import { useApp } from "@/components/AppProvider";
import { api } from "@/lib/api";
import { useState } from "react";
import Link from "next/link";
export default function Profile() {
  const { account: a, authLoading, reloadAccount } = useApp();
  const [status, set] = useState("");
  if (authLoading) return <p>Checking session...</p>;
  if (!a) return <Link href="/login">Sign in</Link>;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form),
      path = form.dataset.path!;
    set("Saving...");
    try {
      if (path === "profile/avatar")
        await api.post(path, undefined, { body: data });
      else if (path === "verify")
        await api.post("auth/email/verification-notification");
      else await api.put(path, Object.fromEntries(data));
      await reloadAccount();
      if (path !== "profile") form.reset();
      set(path === "verify" ? "Verification email requested" : "Saved");
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <div className="mx-auto grid w-full max-w-xl gap-5 p-5 [&_form]:grid [&_form]:gap-3 [&_input]:block [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:p-2 [&_button]:rounded-lg [&_button]:bg-indigo-600 [&_button]:p-3 [&_button]:text-white">
      <h2>
        {a.name} / {a.role}
      </h2>
      {a.last_login_at && (
        <small>Last login {new Date(a.last_login_at).toLocaleString()}</small>
      )}
      {a.avatar_url && (
        <Image
          unoptimized
          src={a.avatar_url}
          width={80}
          height={80}
          alt="Profile"
        />
      )}
      <form data-path="profile/avatar" onSubmit={submit}>
        <input
          type="file"
          required
          name="avatar"
          accept="image/png,image/jpeg,image/webp"
        />
        <button>Upload avatar</button>
      </form>
      <form data-path="profile" onSubmit={submit}>
        <label>
          Name
          <input name="name" required defaultValue={a.name} />
        </label>
        <label>
          Email
          <input type="email" name="email" required defaultValue={a.email} />
        </label>
        <label>
          Business name
          <input name="business_name" defaultValue={a.business_name ?? ""} />
        </label>
        <button>Save profile</button>
      </form>
      {!a.email_verified && (
        <form data-path="verify" onSubmit={submit}>
          <button>Resend verification</button>
        </form>
      )}
      <form data-path="profile/password" onSubmit={submit}>
        {["current_password", "password", "password_confirmation"].map((k) => (
          <label key={k}>
            {k === "password" ? "New password" : k.replace("_", " ")}
            <input name={k} type="password" required />
          </label>
        ))}
        <button>Change password</button>
      </form>
      <p className="sticky bottom-3 bg-white text-black" role="status">
        {status}
      </p>
    </div>
  );
}
