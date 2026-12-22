import Link from "next/link";
import { siteConfig } from "@/lib/site-config";
import { TrialForm } from "./trial-form";

const waSupportHref = `https://wa.me/${siteConfig.supportWhatsapp}?text=${encodeURIComponent(
  "Assalam-o-Alaikum! I want to learn more about Mehmaan PMS for my hotel."
)}`;

export function LandingPage() {
  return (
    <div className="lp-wrap">
      <header className="lp-nav">
        <div className="lp-container lp-nav-inner">
          <Link href="/" className="brand" style={{ color: "var(--ink)" }}>
            <span className="mark">M</span>
            <div>
              <strong>{siteConfig.brandName}</strong>
              <small style={{ color: "var(--muted)" }}>For 10–100 room Pakistani hotels</small>
            </div>
          </Link>
          <div className="lp-nav-links">
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <a href={waSupportHref} target="_blank" rel="noreferrer">WhatsApp Support</a>
            <Link href="/login" className="ghost">Staff Sign In</Link>
            <a href="#trial" className="primary">Request Trial</a>
          </div>
        </div>
      </header>

      <main className="lp-main">
        {/* Hero */}
        <section className="lp-hero lp-container">
          <div className="lp-hero-copy">
            <span className="badge brass">Built for 10–100 room Pakistani hotels · PKR</span>
            <h1>Front desk, housekeeping and bills — one screen. Support on WhatsApp, in Urdu.</h1>
            <p className="lp-sub">
              Replace paper registers and messy spreadsheets. Manage room availability, check-ins,
              housekeeping, and guest bills (Cash, Card, JazzCash, Easypaisa) from your phone or desk —
              with real human support on WhatsApp in Urdu and English.
            </p>
            <p className="hint" style={{ fontWeight: 600, color: "var(--green2)" }}>
              Urdu aur English mein seedha WhatsApp support — koi ticket queue nahi.
            </p>
            <div className="lp-cta-row">
              <a href="#trial" className="primary">Request Free Trial</a>
              <a href={waSupportHref} target="_blank" rel="noreferrer" className="ghost">
                Chat on WhatsApp (Urdu / English)
              </a>
            </div>
            <p className="hint">
              {siteConfig.promises.setupFee} · {siteConfig.promises.billing} · {siteConfig.supportHours}
            </p>
          </div>

          {/* Clean UI mockup matching actual PMS front-desk screen */}
          <div className="card lp-mockup" aria-label="Sample front desk screen layout">
            <div className="lp-mock-bar">
              <strong>Front Desk · Sample Screen Layout</strong>
              <span className="badge">PKR · Live Folio</span>
            </div>
            <div className="lp-mock-kpis">
              <div><small>Rooms</small><strong>20</strong></div>
              <div><small>Housekeeping</small><strong>Clean / Dirty</strong></div>
              <div><small>Payments</small><strong>JazzCash / Cash</strong></div>
            </div>
            <table>
              <thead>
                <tr><th>Room</th><th>Status</th><th>Housekeeping</th><th>Folio</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>201</strong> · Deluxe</td>
                  <td><span className="badge">Checked in</span></td>
                  <td><span className="badge">Inspected</span></td>
                  <td>Settled</td>
                </tr>
                <tr>
                  <td><strong>102</strong> · Standard</td>
                  <td><span className="badge warn">Arrival</span></td>
                  <td><span className="badge bad">Dirty</span></td>
                  <td>Balance tracked</td>
                </tr>
                <tr>
                  <td><strong>301</strong> · Suite</td>
                  <td><span className="badge grey">Vacant</span></td>
                  <td><span className="badge warn">Clean</span></td>
                  <td>Ready to sell</td>
                </tr>
              </tbody>
            </table>
            <p className="hint" style={{ marginTop: 10 }}>
              Illustrative layout of the actual Mehmaan PMS front-desk &amp; housekeeping view.
            </p>
          </div>
        </section>

        {/* Who it is for */}
        <section className="lp-section lp-container">
          <div className="card lp-who">
            <div>
              <h2>Who Mehmaan PMS is built for</h2>
              <p className="hint">
                Designed specifically for <strong>10 to 100-room Pakistani hotels</strong> — hill-station resorts,
                city business hotels, family guest houses, and boutique properties where speed at the front desk matters.
              </p>
            </div>
            <div className="lp-who-pills">
              <span className="badge">Front Desk (Asaan Check-in)</span>
              <span className="badge">Housekeeping (Kamron ki safai)</span>
              <span className="badge">Owners (Hisab-kitab &amp; Audit)</span>
            </div>
          </div>
        </section>

        {/* Core Features */}
        <section id="features" className="lp-section lp-container">
          <div className="lp-sec-head">
            <h2>Everything your hotel runs on, in one place</h2>
            <p className="hint">Simple enough for new front-desk staff to learn in 15 minutes.</p>
          </div>
          <div className="lp-grid-3">
            <div className="card">
              <h3>Reservations &amp; Tape Chart</h3>
              <p className="hint">14-day visual room × date calendar with double-booking prevention across walk-ins, phone, WhatsApp, and direct bookings.</p>
            </div>
            <div className="card">
              <h3>Fast Check-In &amp; Check-Out</h3>
              <p className="hint">Room readiness warnings before handing over keys, balance alerts before checkout, and one-click room shifting.</p>
            </div>
            <div className="card">
              <h3>Housekeeping &amp; Maintenance</h3>
              <p className="hint">Clear room flow (dirty → clean → inspected), floor filters, and Out-of-Order maintenance tracking.</p>
            </div>
            <div className="card">
              <h3>Folios in PKR (Local Payments)</h3>
              <p className="hint">Add room, restaurant, laundry, and minibar charges. Record Cash, Card, JazzCash, Easypaisa, and Bank transfers with printable receipts.</p>
            </div>
            <div className="card">
              <h3>Owner Dashboard &amp; Reports</h3>
              <p className="hint">Live occupancy, ADR, RevPAR, payment-method reconciliation, source-wise revenue, and one-click CSV data export.</p>
            </div>
            <div className="card">
              <h3>Role Permissions &amp; Audit Log</h3>
              <p className="hint">Separate access for Owner, Manager, Front Desk, and Housekeeping. Every rate, discount, charge, and payment change is logged.</p>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="lp-section lp-container">
          <div className="lp-sec-head">
            <h2>Clear monthly pricing in PKR — no surprises</h2>
            <p className="hint">
              {siteConfig.promises.setupFee} · {siteConfig.promises.billing} · No hidden per-booking fees.
            </p>
          </div>
          <div className="lp-grid-3">
            {siteConfig.pricingTiers.map((tier) => (
              <div key={tier.id} className="card lp-price-card">
                <span className="badge grey">{tier.roomsLabel}</span>
                <h3>{tier.name}</h3>
                <div className="lp-price">
                  <strong>Rs {tier.monthlyPkr.toLocaleString("en-PK")}</strong>
                  <span>/month</span>
                </div>
                <p className="hint">{tier.note}</p>
                <ul className="lp-list">
                  <li>Unlimited staff accounts &amp; role permissions</li>
                  <li>Reservations, tape chart &amp; housekeeping</li>
                  <li>PKR folios (Cash, Card, JazzCash, Easypaisa)</li>
                  <li>WhatsApp human support (Urdu &amp; English)</li>
                </ul>
                <a href="#trial" className="primary" style={{ textAlign: "center" }}>Start Free Trial</a>
              </div>
            ))}
          </div>
          <div className="card lp-promises" style={{ marginTop: 16 }}>
            <div>
              <strong>No lock-outs, ever</strong>
              <p className="hint">{siteConfig.promises.gracePeriod}</p>
            </div>
            <div>
              <strong>Your data stays yours</strong>
              <p className="hint">{siteConfig.promises.dataExport}</p>
            </div>
          </div>
        </section>

        {/* Trial & Support */}
        <section id="trial" className="lp-section lp-container">
          <div className="grid two">
            <div className="card">
              <h2>Request a Free Trial or Live Demo</h2>
              <p className="hint" style={{ marginBottom: 14 }}>
                Share your hotel details below. We set up your property and walk your staff through on WhatsApp.
              </p>
              <TrialForm />
            </div>
            <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
              <div className="card">
                <h2>Talk to a human on WhatsApp</h2>
                <p className="hint" style={{ marginBottom: 12 }}>
                  Have a question about your hotel&apos;s rooms, rates, or setup? Message us directly — we answer in Urdu and English.
                </p>
                <p style={{ margin: "0 0 12px", fontWeight: 600 }}>{siteConfig.supportWhatsappDisplay}</p>
                <p className="hint" style={{ marginBottom: 14 }}>{siteConfig.supportHours}</p>
                <a href={waSupportHref} target="_blank" rel="noreferrer" className="primary" style={{ display: "inline-block" }}>
                  Message on WhatsApp
                </a>
              </div>
              <div className="card">
                <h2>Already using Mehmaan PMS?</h2>
                <p className="hint" style={{ marginBottom: 12 }}>
                  Sign in to your hotel&apos;s staff workspace.
                </p>
                <Link href="/login" className="ghost" style={{ display: "inline-block" }}>
                  Staff Sign In →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="lp-section lp-container">
          <div className="lp-sec-head">
            <h2>Frequently asked questions</h2>
          </div>
          <div className="lp-grid-2">
            <div className="card">
              <h3>Is there any setup fee or long-term contract?</h3>
              <p className="hint">No. Monthly billing, zero setup fee, and you can cancel anytime.</p>
            </div>
            <div className="card">
              <h3>What happens if our renewal payment is delayed?</h3>
              <p className="hint">We never lock you out mid-stay. You get a 30-day read-only grace period and full CSV export of all guest and folio records.</p>
            </div>
            <div className="card">
              <h3>Does it work on phones and older PCs?</h3>
              <p className="hint">Yes. It is a lightweight web app designed to load quickly on mobile phones, tablets, and front-desk browsers.</p>
            </div>
            <div className="card">
              <h3>How do we get support if staff gets stuck?</h3>
              <p className="hint">Direct human support on WhatsApp in Urdu and English ({siteConfig.supportHours}).</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div>
            <strong>{siteConfig.brandName}</strong>
            <p className="hint">Hotel management software for 10–100 room Pakistani hotels.</p>
          </div>
          <div className="lp-footer-links">
            <a href="#pricing">Pricing</a>
            <a href="#trial">Request Trial</a>
            <a href={waSupportHref} target="_blank" rel="noreferrer">WhatsApp Support</a>
            <Link href="/login">Staff Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
