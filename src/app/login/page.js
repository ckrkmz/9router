"use client";

import { useState, useEffect } from "react";
import { Card, Button, Input } from "@/shared/components";
import { APP_CONFIG } from "@/shared/constants/config";
import { useTf } from "@/i18n/runtime";

export default function LoginPage() {
  const tf = useTf();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [resetHint, setResetHint] = useState("");
  const [retryAfter, setRetryAfter] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasPassword, setHasPassword] = useState(null);
  const [authMode, setAuthMode] = useState("password");
  const [ssoType, setSsoType] = useState("oidc");
  const [oidcConfigured, setOidcConfigured] = useState(false);
  const [oidcLoginLabel, setOidcLoginLabel] = useState("Sign in with OIDC");
  const [samlConfigured, setSamlConfigured] = useState(false);
  const [samlLoginLabel, setSamlLoginLabel] = useState("Sign in with SAML SSO");
  const [mustChange, setMustChange] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  // Countdown for rate-limit
  useEffect(() => {
    if (retryAfter <= 0) return;
    const id = setInterval(() => setRetryAfter((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [retryAfter]);

  useEffect(() => {
    async function checkAuth() {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const baseUrl = typeof window !== "undefined" ? window.location.origin : "";

      try {
        const res = await fetch(`${baseUrl}/api/auth/status`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          if (data.authenticated === true || data.role === "admin") {
            window.location.assign("/dashboard");
            return;
          }
          setHasPassword(!!data.hasPassword);
          setAuthMode(data.authMode || "password");
          setSsoType(data.ssoType || "oidc");
          setOidcConfigured(data.oidcConfigured === true);
          setOidcLoginLabel(data.oidcLoginLabel || "Sign in with OIDC");
          setSamlConfigured(data.samlConfigured === true);
          setSamlLoginLabel(data.samlLoginLabel || "Sign in with SAML SSO");
        } else {
          // Safe fallback on non-OK response to avoid infinite loading state.
          setHasPassword(true);
        }
      } catch (err) {
        clearTimeout(timeoutId);
        setHasPassword(true);
      }
    }
    checkAuth();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResetHint("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.mustChangePassword) {
          setMustChange(true);
          return;
        }
        window.location.assign("/dashboard");
      } else {
        const data = await res.json();
        setError(data.error || "Invalid password");
        if (data.resetHint) setResetHint(data.resetHint);
        if (data.retryAfter) setRetryAfter(Number(data.retryAfter));
      }
    } catch (err) {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Force a new password before entering the dashboard (default + remote).
  const handleSetNewPassword = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: password, newPassword }),
      });
      if (res.ok) {
        window.location.assign("/dashboard");
      } else {
        const data = await res.json();
        setError(data.error || "Failed to set password");
      }
    } catch (err) {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleOidcLogin = () => {
    window.location.href = "/api/auth/oidc/start";
  };

  const handleSamlLogin = () => {
    window.location.href = "/api/auth/saml/start";
  };

  const isSsoEnabled = ["sso", "oidc", "saml", "both"].includes(authMode);
  const activeSsoType = ssoType || (authMode === "saml" ? "saml" : "oidc");

  const samlAvailable = isSsoEnabled && activeSsoType === "saml" && samlConfigured;
  const oidcAvailable = isSsoEnabled && activeSsoType === "oidc" && oidcConfigured;
  const ssoAvailable = samlAvailable || oidcAvailable;

  const passwordAvailable = authMode === "password" || authMode === "both" || !ssoAvailable;

  // Show loading state while checking password
  if (hasPassword === null) {
    return (
      <div className="sidebar-glow min-h-screen flex items-center justify-center p-4" role="status" aria-label="Loading">
        <span className="flex size-11 items-center justify-center rounded-[11px] bg-brand-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] animate-pulse">
          <span className="material-symbols-outlined text-[24px]">hub</span>
        </span>
      </div>
    );
  }

  return (
    <div className="sidebar-glow app-chrome relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-4">
      {/* Hairline frame lines — same drafting grid feel as the design boards */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[22%] border-t border-dashed border-border" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[22%] border-t border-dashed border-border" />
      <div className="route-in relative z-10 w-full max-w-[380px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-[9px] bg-white text-black shadow-sm">
              <span className="material-symbols-outlined text-[22px]">asterisk</span>
            </span>
            <span className="flex size-9 items-center justify-center rounded-[9px] bg-brand-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
              <span className="material-symbols-outlined text-[20px]">hub</span>
            </span>
          </div>
          <h1 className="text-[22px] font-medium tracking-tight text-text-main">Sign in to {APP_CONFIG.name}</h1>
          <p className="mt-1.5 text-[13px] text-text-muted">
            {samlAvailable
              ? "Sign in with SAML 2.0 Single Sign-On"
              : oidcAvailable
              ? "Sign in with your OIDC provider to access the dashboard"
              : "Enter your password to access the dashboard"}
          </p>
        </div>

        <Card padding="lg" elev className="bg-surface/90 backdrop-blur">
          {mustChange ? (
            <form onSubmit={handleSetNewPassword} className="flex flex-col gap-4">
              <p className="text-[13px] text-brand-300 text-center">
                Set a new password before accessing the dashboard remotely.
              </p>
              <div className="flex flex-col gap-2">
                <label className="text-[13px] font-medium text-text-muted">New password</label>
                <Input
                  type="password"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  autoFocus
                />
                {error && <p className="text-[13px] text-danger">{error}</p>}
              </div>
              <Button type="submit" variant="primary" className="w-full" loading={loading} disabled={!newPassword}>
                Set password
              </Button>
            </form>
          ) : (
          <div className="flex flex-col gap-4">
            {samlAvailable && (
              <Button type="button" variant="primary" className="w-full" onClick={handleSamlLogin}>
                {samlLoginLabel}
              </Button>
            )}

            {oidcAvailable && (
              <Button type="button" variant="primary" className="w-full" onClick={handleOidcLogin}>
                {oidcLoginLabel}
              </Button>
            )}

            {ssoAvailable && passwordAvailable && <div className="h-px bg-border/60" />}

            {passwordAvailable ? (
              <form onSubmit={handleLogin} className="flex flex-col gap-4">
                {isSsoEnabled && !ssoAvailable && (
                  <p className="text-[13px] text-brand-300 text-center">
                    {activeSsoType === "saml" ? "SAML SSO" : "OIDC"} login is enabled, but configuration is incomplete. Password login is still available for recovery.
                  </p>
                )}

                {authMode === "both" && ssoAvailable && (
                  <p className="text-[13px] text-text-muted text-center">
                    Password and {activeSsoType === "saml" ? "SAML SSO" : "OIDC"} login are both enabled.
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  <label className="text-[13px] font-medium text-text-muted">Password</label>
                  <Input
                    type="password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoFocus={!oidcAvailable}
                  />
                  {error && <p className="text-[13px] text-danger">{error}</p>}
                  {retryAfter > 0 && (
                    <p className="text-[13px] text-brand-300">
                      Locked. Retry in <span className="font-mono">{retryAfter}s</span>.
                    </p>
                  )}
                  {resetHint && (
                    <p className="text-[13px] text-text-muted">
                      Forgot password? Open <code className="bg-bg-alt px-1 rounded-[5px]">9router</code> CLI on the host → <b>Settings</b> → <b>Reset Password to Default</b>.
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  loading={loading}
                  disabled={retryAfter > 0}
                >
                  {retryAfter > 0 ? tf("Wait {seconds}s", { seconds: retryAfter }) : "Sign in"}
                </Button>

                <p className="mt-1 text-center text-[12px] text-text-subtle">
                  Default password is <code className="rounded-[5px] border border-border bg-bg-alt px-1.5 py-px font-mono text-[11px] text-text-muted">123456</code>
                </p>
                {hasPassword === false && (
                  <div className="banner-amber flex items-start gap-2 rounded-[8px] px-3 py-2 text-[12px] text-brand-300">
                    <span className="material-symbols-outlined text-[16px]">shield</span>
                    <span>No password set. You will be asked to set one when logging in remotely.</span>
                  </div>
                )}
              </form>
            ) : (
              error && <p className="text-[13px] text-danger">{error}</p>
            )}
          </div>
          )}
        </Card>
        <p className="mt-5 flex items-center justify-center gap-2 text-[11px] text-text-subtle">
          <span className="size-1.5 rounded-full bg-success" />
          Local AI gateway
          <span className="opacity-50">·</span>
          <span className="font-mono">v{APP_CONFIG.version}</span>
        </p>
      </div>
    </div>
  );
}
