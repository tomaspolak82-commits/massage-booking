// No "use client" here: only the client component booking-form.tsx uses this file, so it runs in the browser too.
import type {} from "altcha/types/react";
import { useEffect, useRef } from "react";

export type AltchaState = "unverified" | "verifying" | "verified" | "expired" | "error" | "code";

// ALTCHA proof of work for the booking form (spec R-18, F-5; plan phase 5, T6; docs/decisions.md 2026-11-08).
// The only file that loads the widget (rule A-20). When the form is sent, the widget fetches a new challenge from
// /api/altcha, solves it without any puzzle and sends the form again with the hidden field "altcha".
// It shows nothing itself: the form shows the state with texts from cs.ts (onStateChange).
const CONFIGURATION = JSON.stringify({ humanInteractionSignature: false, hideLogo: true, hideFooter: true });

export function AltchaWidget({ onStateChange }: { onStateChange: (state: AltchaState) => void }) {
  const widget = useRef<HTMLElement>(null);

  useEffect(() => {
    // The widget is a web component that needs the browser, so it is loaded only there.
    void import("altcha");
    const element = widget.current;
    const listener = (event: Event) => onStateChange((event as CustomEvent<{ state: AltchaState }>).detail.state);
    element?.addEventListener("statechange", listener);
    return () => element?.removeEventListener("statechange", listener);
  }, [onStateChange]);

  return <altcha-widget ref={widget} challenge="/api/altcha" auto="onsubmit" display="invisible" configuration={CONFIGURATION} />;
}
