import React from "react";
import { RefreshCw, Sparkles } from "lucide-react";

/**
 * Last-resort safety net for render errors.
 *
 * Without this, any exception thrown while rendering unmounts the whole tree and
 * leaves a blank white page with no explanation. The store data lives in MongoDB,
 * so reloading is a safe recovery.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.handleReload = this.handleReload.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Keep the message in the console for debugging; never render it to the user.
    console.error("Ba'Oré inventory screen failed to render:", error?.message, info?.componentStack);
  }

  handleReload() {
    window.location.reload();
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="auth-shell">
        <div className="auth-panel auth-panel-solo">
          <section className="auth-card">
            <div className="eyebrow"><Sparkles size={12} /> Ba'Oré Cosmetics</div>
            <h2>Something went wrong</h2>
            <p className="muted">
              This screen stopped unexpectedly. Your products, stock movements, and accounts
              are stored on the server and were not changed.
            </p>
            <button type="button" className="primary-btn auth-submit" onClick={this.handleReload}>
              <RefreshCw size={15} /> Reload the store
            </button>
          </section>
        </div>
      </div>
    );
  }
}
