/** Friendly text for the short error codes the auth routes put in the URL (never provider text). */
export const AUTH_NOTICES: Record<string, string> = {
  oauth_cancelled: "Google sign-in was cancelled. You can try again or use your email.",
  oauth_failed: "Google sign-in didn't complete. Please try again.",
  google_unavailable: "Google sign-in isn't available right now. Please use your email.",
  link_expired: "That link has expired or was already used. Sign in, or ask for a new link.",
  invalid_link: "That link isn't valid. Sign in, or ask for a new link.",
  unavailable: "Sign-in is unavailable right now. Please try again shortly.",
};

export function noticeFor(params: { error?: string | string[]; signed_out?: string | string[]; reset?: string | string[] }) {
  const error = typeof params.error === "string" ? params.error : undefined;
  if (error && AUTH_NOTICES[error]) return { tone: "error" as const, text: AUTH_NOTICES[error] };
  if (params.signed_out) return { tone: "info" as const, text: "You've signed out." };
  if (params.reset) return { tone: "info" as const, text: "Your password was updated. Sign in with the new one." };
  return undefined;
}
