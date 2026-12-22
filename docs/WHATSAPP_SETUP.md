# Meta WhatsApp Cloud API Setup Guide (Mehmaan PMS)

Mehmaan PMS works **out of the box without Meta API credentials** in human-approved `wa.me` deep-link mode. When you are ready to enable automated inbound/outbound WhatsApp Cloud API messaging, complete the steps below.

## 1. Meta Business Verification & Number Registration
1. Create or open your **Meta Business Portfolio** at `business.facebook.com` and complete **Business Verification** (NTN/SECP/utility bill).
2. In **Meta for Developers** (`developers.facebook.com`), create a **Business** app and add the **WhatsApp** product.
3. Add and verify your hotel's WhatsApp Business phone number (must not be currently active on the regular WhatsApp mobile app).
4. Copy your **Phone Number ID** and generate a permanent **System User Access Token** with `whatsapp_business_messaging` and `whatsapp_business_management` permissions.

## 2. Environment Secrets (Never commit to Git)
Configure these secrets in your deployment environment (e.g., Cloudflare Workers secrets via `wrangler secret put` or `.dev.vars` locally):

- `WHATSAPP_TOKEN`: Permanent Meta System User Access Token
- `WHATSAPP_PHONE_ID`: Default Meta Phone Number ID (or set per-hotel `waPhoneNumberId` in Hotel Settings)
- `WHATSAPP_VERIFY_TOKEN`: Random secret string you choose for webhook verification
- `WHATSAPP_APP_SECRET`: Meta App Secret (used to verify `x-hub-signature-256` on incoming webhooks)

## 3. Webhook Configuration
1. In Meta App Dashboard → **WhatsApp → Configuration → Webhook**:
   - **Callback URL**: `https://<your-domain>/api/whatsapp/webhook`
   - **Verify Token**: Exact value of `WHATSAPP_VERIFY_TOKEN`
2. Subscribe to the `messages` webhook field.

## 4. Required Message Templates (Meta Approval)
Submit these utility templates in Meta WhatsApp Manager before sending business-initiated messages outside the 24-hour customer service window:
- `mehmaan_checkin_welcome`: Room number, Wi-Fi details, check-out time, Guest Portal link
- `mehmaan_checkout_bill`: Final bill total, paid amount, balance, receipt link, optional Google review link
- `mehmaan_deposit_request`: Hold expiry time, deposit amount, hotel bank/JazzCash/Easypaisa details
- `mehmaan_booking_confirmed`: Reservation confirmation with dates and room type

## 5. Safety Guardrails Built Into Mehmaan
- **No invented prices or availability**: Quotes come strictly from live `RoomType` rates and `isRoomAvailable`.
- **No auto-confirmed payments**: Holds never convert to reservations until staff (or a verified payment webhook) confirms receipt.
- **Sensitivity approval gate**: Complaints, refunds, discounts, and billing disputes are drafted for staff approval and never sent automatically.
- **Human Takeover & Owner Kill Switch**: Staff can pause automation per guest in one tap; Owner can disable all automation per hotel instantly.
