"use client";

import { useEffect, useState } from "react";
import { ThreeDot } from "react-loading-indicators";
import { DotLottieReact } from "@lottiefiles/dotlottie-react";

const JOURNAL_NAME = "Journal of AI Enabled Innovation and Discovery";

/**
 * Loading indicator.
 *   overlay  cover the whole page (e.g. while submitting)
 *   type     "submission" shows the animated submission illustration
 *   compact  small inline version for panels and tabs
 *   message  text under the indicator (defaults to the journal name / "Loading...")
 */
export default function Loader({ overlay = false, type = "default", compact = false, message }) {
  const [lottieFailed, setLottieFailed] = useState(false);
  const [lottie, setLottie] = useState(null);

  // The submission animation is loaded from lottie.host; if it cannot be loaded
  // (offline, blocked), show the dots instead of an empty box
  useEffect(() => {
    if (!lottie) return undefined;
    const onError = () => setLottieFailed(true);
    lottie.addEventListener("loadError", onError);
    return () => lottie.removeEventListener("loadError", onError);
  }, [lottie]);

  const dots = (
    <ThreeDot variant="bounce" color="#059669" size={compact ? "small" : "large"} />
  );

  let content;
  if (type === "submission") {
    content = (
      <div className="flex flex-col items-center gap-4 px-6 text-center">
        <div className="flex h-64 w-64 items-center justify-center">
          {lottieFailed ? (
            dots
          ) : (
            <DotLottieReact
              src="https://lottie.host/90a57db9-ec75-45b5-84f9-9fb284ab5011/6cBgXFtf3z.lottie"
              loop
              autoplay
              dotLottieRefCallback={setLottie}
            />
          )}
        </div>
        <p className="text-xl font-bold text-emerald-700">
          {message || "Finalizing Your Submission..."}
        </p>
        <p className="text-sm text-slate-600">Please do not close this window</p>
      </div>
    );
  } else {
    content = (
      <div className={`flex flex-col items-center text-center ${compact ? "gap-2" : "gap-3 px-6"}`}>
        {dots}
        <p
          className={`max-w-xs text-balance font-semibold leading-snug text-emerald-700 sm:max-w-md ${
            compact ? "text-xs" : "text-sm"
          }`}
        >
          {message || (compact ? "Loading..." : JOURNAL_NAME)}
        </p>
      </div>
    );
  }

  const status = { role: "status", "aria-live": "polite", "aria-busy": true };

  if (overlay) {
    return (
      <div {...status} className="fixed inset-0 z-[100] flex items-center justify-center bg-white/90 backdrop-blur-md">
        {content}
      </div>
    );
  }

  if (compact) {
    return <div {...status} className="flex items-center justify-center py-10">{content}</div>;
  }

  return <div {...status} className="flex min-h-[50vh] items-center justify-center">{content}</div>;
}
