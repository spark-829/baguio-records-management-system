// Labels for rms_access_log events (English; pages wrap them in t()).
export const ACCESS_EVENT_LABEL: Record<string, string> = {
  login_success: "Signed in",
  login_failed: "Failed sign-in",
  account_locked: "Account locked",
  locked_attempt: "Sign-in while locked",
  logout: "Signed out",
  idle_logout: "Signed out (inactive)",
  mfa_verified: "Two-step code accepted",
  view_record: "Opened record",
  download: "Downloaded file",
};
