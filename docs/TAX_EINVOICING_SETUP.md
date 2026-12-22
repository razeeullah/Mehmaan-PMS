# Tax-Ready Invoicing & PRA / FBR E-Invoicing Setup Guide

Mehmaan PMS models provincial sales tax, payment-method rate splits (Cash vs Digital), bed tax, sequential tax invoices, and credit notes out of the box. **Live government e-invoicing stays disabled per hotel until your accountant/owner completes registration and adds credentials.**

## Official Primary Sources
- **Punjab Revenue Authority (PRA) e-IMS**: `https://pra.punjab.gov.pk` (Punjab Sales Tax on Services Act, 2012)
- **Federal Board of Revenue (FBR) / PRAL Digital Invoicing**: `https://fbr.gov.pk` and `https://e.fbr.gov.pk`
- **Islamabad Capital Territory (ICT) Bed Tax reference**: West Pakistan Finance Act, 1965 (`https://na.gov.pk`)

## 1. PRA e-IMS Setup (Punjab Hotels)
1. Confirm with your tax advisor whether your property crosses the PRA turnover threshold for mandatory e-IMS integration.
2. Register your property on the PRA portal and request **e-IMS POS/Software Integration** credentials.
3. Configure your hotel's **Province = Punjab**, **Authority = PRA**, **NTN/STRN**, and your accountant-verified **Cash vs Digital** rates in **Tax Invoices & Settings**.
4. Set environment secrets on your server (never in code or DB):
   - `PRA_EIMS_URL` (PRA e-IMS endpoint)
   - `PRA_EIMS_TOKEN` (PRA API token / key)

## 2. FBR / PRAL Digital Invoicing Setup
1. Log into `https://e.fbr.gov.pk` → **Registration → Digital Invoicing / POS Client Registration**.
2. Submit your static server IP address to FBR/PRAL for sandbox and production whitelisting.
3. Test first against FBR Sandbox (`https://esp.fbr.gov.pk:8244/DigitalInvoicing/v1/PostInvoiceData_v1`).
4. Set environment secrets:
   - `FBR_DI_URL` (sandbox or production `gw.fbr.gov.pk` endpoint)
   - `FBR_DI_TOKEN` (Bearer token)

## 3. Open Legal / Accountant Questions to Confirm Per Property
- **Turnover & Thresholds**: Whether the property is above provincial mandatory e-IMS/FBR thresholds.
- **Cash vs Digital Rates**: Exact current Finance Act rates for room rent vs restaurant/food vs other services in your province.
- **Bed Tax**: Whether a municipal/excise bed tax applies in your territory (e.g., ICT vs Punjab/Sindh/KP) and whether it is percentage-based or fixed PKR per night.
- **Input Tax Claims**: Reduced digital rates in some provinces disallow input tax adjustment — confirm with your accountant.
