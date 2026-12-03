import React from "react";
import { ChevronRight, Sparkles } from "lucide-react";
import { PasswordInput } from "../layout/PasswordInput";
import { Toast } from "../layout/Toast";

export function LoginScreen({ username, setUsername, password, setPassword, loginError, setLoginError, loginPending, handleLogin, toast }) {
  return (
    <main className="auth-shell auth-login-shell">
      <div className="auth-login-panel">
        <section className="auth-brand-panel" aria-label="Ba'Oré Cosmetics">
          <div className="auth-brand-copy">
            <div className="showcase-kicker"><span /> BA'ORÉ COSMETICS <span /></div>
            <h1 className="showcase-wordmark auth-brand-wordmark">BA'ORÉ</h1>
            <p>Beauty, bottled.</p>
          </div>
        </section>
        <section className="auth-login-side" aria-label="Sign in to your account">
          <div className="auth-card">
            <form className="auth-form" onSubmit={handleLogin}>
              <div className="eyebrow"><Sparkles size={12} /> Store sign in</div>
              <h2>Welcome back</h2>
              <p className="muted">Use your store username. The account role opens the tools you need.</p>
              <label>
                Username
                <input
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setLoginError(""); }}
                  placeholder="Enter your username"
                  autoComplete="username"
                />
              </label>
              <label>
                Password
                <PasswordInput
                  id="login-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setLoginError(""); }}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  label="password"
                />
              </label>
              {loginError && <p className="form-error">{loginError}</p>}
              <button type="submit" className="primary-btn auth-submit" disabled={loginPending}>
                {loginPending ? "Signing in" : "Sign in"} {!loginPending && <ChevronRight size={16} />}
              </button>
            </form>
          </div>
        </section>
      </div>
      <Toast toast={toast} />
    </main>
  );
}
