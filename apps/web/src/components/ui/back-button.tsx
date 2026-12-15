import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

/** Navigates back to the previous in-app screen, or falls back to a safe route when opened directly. */
export function BackButton({
  fallback,
  label = "Kembali ke menu sebelumnya",
}: {
  fallback: string;
  label?: string;
}) {
  const navigate = useNavigate();
  const [canGoBack] = useState(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    return typeof idx === "number" && idx > 0;
  });

  const handleBack = () => {
    if (canGoBack) {
      navigate(-1);
    } else {
      navigate(fallback);
    }
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className="t-link inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-3.5 w-3.5" /> {label}
    </button>
  );
}
