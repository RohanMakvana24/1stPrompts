export function oauthErrorMessage(code?: string | null): string {
  switch (code) {
    case "google_not_configured":
      return "Google sign-in is not available right now. Please use your email and password.";
    case "google_cancelled":
      return "Google sign-in was cancelled. You can try again or use your email and password.";
    case "invalid_state":
      return "Your Google sign-in session expired or was invalid. Please try again.";
    case "missing_identity":
      return "We could not get your Google account details. Please try again.";
    case "google_email_unverified":
      return "Your Google email is not verified. Verify it with Google and try again.";
    case "account_unverified":
      return "An account with this email exists but is not verified. Sign in with your password and verify your email, then connect Google from your profile.";
    case "account_inactive":
      return "This account has been deactivated. Please contact support.";
    case "account_deleted":
      return "This account is no longer available. Please contact support.";
    case "provider_already_linked":
      return "This Google account is already linked to another account. Sign in with your password instead.";
    case "google_admin_not_allowed":
      return "Google sign-in is for customer accounts only. Administrators should sign in with their password.";
    case "customer_only":
      return "Google sign-in is available for customer accounts only.";
    case "already_signed_in":
      return "You are already signed in. Manage Google from your profile or sign out first.";
    case "not_signed_in":
      return "Please sign in to continue.";
    case "reauth_required":
      return "Please confirm your identity to continue.";
    case "email_not_verified":
      return "Verify your email address before connecting Google.";
    case "google_already_connected":
      return "A Google account is already connected. Disconnect it first to connect another.";
    case "google_not_connected":
      return "Connect a Google account first.";
    case "google_identity_mismatch":
      return "That Google account does not match the one connected to this account.";
    case "account_mismatch":
      return "This Google sign-in does not match the signed-in account. Please try again.";
    case "google_failed":
    default:
      return "We could not complete Google sign-in. Please try again.";
  }
}

export function oauthSuccessMessage(value?: string | null): string | null {
  switch (value) {
    case "google_registered":
      return "Welcome to 1stPrompt! Your account is ready.";
    case "google_login":
      return "Welcome back!";
    case "google_connected":
      return "Google account connected.";
    case "google_verified":
      return "Google account verified.";
    default:
      return null;
  }
}
