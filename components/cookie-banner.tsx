"use client";

import { useEffect, useState } from "react";

const COOKIE_NAME = "mehmaan_cookie_consent";

function hasConsentCookie() {
  return document.cookie.split("; ").some((c) => c.startsWith(`${COOKIE_NAME}=`));
}

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!hasConsentCookie()) setVisible(true);
  }, []);

  if (!visible) return null;

  function choose(value: "all" | "essential") {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_NAME}=${value}; Max-Age=15552000; Path=/; SameSite=Lax${secure}`;
    setVisible(false);
  }

  return (
    <div className="cookie-banner no-print" role="dialog" aria-label="Cookie preferences">
      <div>
        <strong>Cookies &amp; Privacy</strong>
        <p style={{ margin: "4px 0 0", opacity: 0.85 }}>
          We use essential cookies for login security and optional cookies to remember your recent booking and speed up future stays.
        </p>
      </div>
      <div className="actions">
        <button
          type="button"
          className="mini"
          style={{ background: "transparent", color: "#eaf3ee", borderColor: "rgba(255,255,255,.3)" }}
          onClick={() => choose("essential")}
        >
          Essential only
        </button>
        <button
          type="button"
          className="mini primary-mini"
          onClick={() => choose("all")}
        >
          Accept all
        </button>
      </div>
    </div>
  );
}
