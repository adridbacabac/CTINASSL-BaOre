import React from "react";
import { Sparkles } from "lucide-react";

export function Toast({ toast }) {
  return toast && <div className="toast" role="status" aria-live="polite"><Sparkles size={15} /> {toast}</div>;
}
