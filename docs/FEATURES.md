# Mehmaan PMS — Complete Feature List

Legend: **[v0.1]** already in prototype · **[P1]** production MVP ·
**[P2]** growth phase · **[P3]** advanced/enterprise · **[AI]** AI feature

## 1. Core PMS & Reservations
- [P1] Multi-hotel SaaS (tenant isolation, hotel_id on every record)
- [v0.1] Reservation create/edit/cancel, walk-in, phone, WhatsApp, direct website sources
- [P1] Tape-chart calendar (rooms × dates, drag to move/extend booking)
- [v0.1] Availability engine, double-booking prevention
- [P1] Group bookings, corporate/travel-agent bookings, allotments
- [P1] Waitlist, overbooking rules, no-show handling, cancellation policies
- [P1] Room blocking (maintenance, owner use, VIP hold)
- [P2] Day-use/hourly bookings, long-stay plans
- [P1] Rate plans: seasonal, weekend, corporate, package, promo codes
- [P1] Taxes/service charges configurable per hotel

## 2. Front Desk
- [v0.1] Check-in / check-out with balance warning
- [P1] Early check-in, late checkout with charges
- [P1] Guest registration card (print/digital), CNIC/passport capture
- [P2] Digital check-in link for guest before arrival
- [P1] Room move/upgrade/downgrade mid-stay
- [P1] Wake-up calls, guest requests/tasks, lost & found log
- [P1] Shift handover notes, cash drawer open/close per shift
- [P2] Key card / smart lock integration

## 3. Rooms, Housekeeping & Maintenance
- [v0.1] Room types, rooms, floors, occupancy status
- [v0.1] Housekeeping: dirty → clean → inspected
- [P1] Housekeeping task assignment, priority by arrival time/VIP
- [P1] Maintenance tickets, room out-of-order, recurring tasks
- [P2] Minibar inventory per room, laundry tracking
- [P2] Staff mobile view for housekeeping updates

## 4. Billing, Payments & Accounting
- [v0.1] Guest folio: room + extra charges − payments = balance
- [v0.1] Payments: cash, card, JazzCash, Easypaisa, bank transfer
- [P1] Invoice/receipt PDF + print, tax invoice, split bill, split payment
- [P1] Advance/deposit, refunds, discounts with approval limits
- [P1] Night audit, daily cash/card reconciliation
- [P1] City ledger (company credit accounts), travel-agent commission
- [P2] Expense tracking, vendor payments, petty cash
- [P2] Accounting export (Excel/CSV, QuickBooks/Tally-style formats)
- [P2] Online payment links (card/JazzCash/Easypaisa gateways)
- [P3] Full double-entry accounting module

## 5. Guest CRM & Marketing
- [P1] Guest profiles, stay history, preferences, VIP/blacklist flags
- [P1] Repeat-guest recognition, birthday/anniversary offers
- [P2] Loyalty points, membership tiers, referral codes
- [P2] Email/WhatsApp campaigns, abandoned-booking follow-up
- [P1] Review collection after checkout, Google review link
- [P2] Guest feedback/complaint tracking with resolution status

## 6. Direct Booking Engine & Hotel Website
- [P1] Public booking page per hotel (live availability, instant hold)
- [P1] WhatsApp enquiry/confirmation from booking page
- [P2] Hotel website builder/templates, SEO pages, offers/packages
- [P2] Promo codes, gift vouchers, package builder (room+meals+activity)
- [P2] Multi-language (English/Urdu), multi-currency display

## 7. Channel Manager & OTAs
- [P2] Booking.com, Agoda, Expedia sync (rates, availability, reservations)
- [P2] Google Hotel Ads / free booking links
- [P2] OTA commission tracking, rate parity alerts
- [P3] GDS connectivity, metasearch integrations

## 8. Restaurant, POS & Events
- [v0.1] Post restaurant/laundry/minibar charges to room folio
- [P2] Restaurant POS: tables, KOT, menu, takeaway/delivery orders
- [P2] Room-service ordering (guest QR menu → kitchen → folio)
- [P2] Banquet/hall bookings, wedding/event calendar, quotations
- [P2] Inventory: stock, recipes, wastage, purchase orders, suppliers

## 9. Staff & HR
- [v0.1] Roles: Owner, Manager, Front Desk, Housekeeping (+ Accountant, Restaurant in P1)
- [P1] Staff accounts, permissions per module, activity log per user
- [P2] Attendance, shifts/roster, leave, payroll, staff advances
- [P2] Task management across departments

## 10. Reports & Analytics
- [v0.1] Occupancy, ADR, RevPAR, revenue tonight, arrivals/departures, dues
- [v0.1] Revenue by booking source
- [P1] Daily/monthly/yearly revenue, occupancy forecast, pickup report
- [P1] Payment-method report, discount report, cancellation/no-show report
- [P1] Housekeeping, maintenance, guest-history reports
- [P2] Owner dashboard with trends, comparison vs last month/year
- [P1] Export PDF/Excel, scheduled email/WhatsApp reports

## 11. Communication
- [P1] WhatsApp confirmations, reminders, checkout/invoice messages
- [P1] SMS + email templates (booking, reminder, thank-you, review request)
- [P2] Unified guest inbox (WhatsApp + website chat + email)
- [P2] Broadcast offers to past guests (opt-in only)

## 12. AI Features
- [v0.1][AI] Owner daily briefing from live data
- [v0.1][AI] Pricing suggestions with reasons (owner approves)
- [v0.1][AI] WhatsApp reply drafts using live rates/availability
- [P1][AI] WhatsApp AI front desk (Urdu/English): availability, quotes,
  booking hold, FAQs, human handoff — never invents price/availability
- [P1][AI] AI upsell offers (breakfast, late checkout, upgrade)
- [P1][AI] Review reply drafts + complaint summaries
- [P2][AI] Demand forecasting + dynamic pricing automation
- [P2][AI] CNIC/passport OCR auto-fill (with consent)
- [P2][AI] Fraud/anomaly alerts: unusual discounts, deleted charges, cash mismatch
- [P2][AI] Voice agent for phone bookings (Urdu/English)
- [P3][AI] Guest personalization: preferences, repeat-stay suggestions
- [P3][AI] Predictive maintenance, energy-use insights

## 13. SaaS Platform (selling the software itself)
- [P1] Hotel onboarding wizard, trial accounts, demo data
- [P1] Subscription plans, per-room pricing, billing/invoices for hotels
- [P2] Super-admin panel: all hotels, usage, support tickets
- [P2] Feature flags per plan, white-label branding per hotel
- [P3] Public API + webhooks for third-party integrations
- [P3] Reseller/partner commissions

## 14. Security, Compliance & Reliability
- [P1] Login, hashed passwords, role permissions, session security
- [v0.1] Audit log (who did what, money/rate changes)
- [P1] Daily automated backups, data export for hotel owner
- [P1] Guest ID data encryption, access logging, retention policy
- [P2] Two-factor authentication, IP restrictions for owner
- [P2] Offline-tolerant PWA for weak internet, sync on reconnect
- [P2] Configurable guest-register export for local authority reporting

## 15. Mobile & Owner Access
- [P1] Responsive web app / PWA (phone, tablet, desktop)
- [P2] Owner mobile app: live occupancy, revenue, approvals, alerts
- [P2] Push notifications: new booking, payment, complaint, low occupancy
- [P3] Native Android/iOS staff apps
