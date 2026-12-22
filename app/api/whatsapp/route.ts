import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sendWhatsAppMessage, normalizePkPhone } from "@/lib/whatsapp";
import { audit } from "@/lib/data";
import { newId, nowISO, repo } from "@/lib/db";
import { confirmHoldDeposit, handleIncomingWhatsAppMessage } from "@/lib/whatsapp-journey";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "kill_switch") {
    if (session.role !== "OWNER") {
      return NextResponse.json({ error: "Only Owner can toggle WhatsApp automation kill switch." }, { status: 403 });
    }
    const hotel = await repo.hotelById(session.hotelId);
    if (!hotel) return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : hotel.waAutomationEnabled === 0;
    const holdMinutes = Math.max(15, Math.min(1440, Number(body.holdMinutes ?? hotel.waHoldMinutes ?? 120)));
    const phoneNumberId = body.waPhoneNumberId !== undefined ? (String(body.waPhoneNumberId).trim() || null) : (hotel.waPhoneNumberId ?? null);

    await repo.setHotelWaConfig(session.hotelId, enabled ? 1 : 0, holdMinutes, phoneNumberId);
    await audit(session.hotelId, session, `WhatsApp automation ${enabled ? "ENABLED" : "DISABLED (Kill Switch)"} (hold ${holdMinutes}m)`);
    return NextResponse.json({ ok: true, enabled, holdMinutes });
  }

  if (action === "approve_draft") {
    const logId = String(body.logId || "");
    const draft = await repo.waLogById(session.hotelId, logId);
    if (!draft) return NextResponse.json({ error: "Draft not found." }, { status: 404 });
    const finalMessage = String(body.message || draft.message).trim();
    if (!finalMessage) return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });

    const sent = await sendWhatsAppMessage({
      hotelId: session.hotelId,
      reservationId: draft.reservationId,
      phone: draft.phone,
      template: draft.template,
      message: finalMessage,
      isHuman: true,
    });
    await repo.approveWhatsappDraft(session.hotelId, logId, sent.status, session.name);
    await audit(session.hotelId, session, `Approved & sent WhatsApp draft to ${draft.phone}`);
    return NextResponse.json({ ok: true, status: sent.status });
  }

  if (action === "confirm_deposit") {
    const holdId = String(body.holdId || "");
    const paymentMethod = String(body.paymentMethod || "JazzCash");
    const amountRs = body.amountRs !== undefined ? Number(body.amountRs) : undefined;
    const result = await confirmHoldDeposit({
      hotelId: session.hotelId,
      holdId,
      session,
      paymentMethod,
      amountRs,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, reservationId: result.reservationId });
  }

  if (action === "simulate_inbound") {
    const phone = String(body.phone || "").trim();
    const text = String(body.text || "").trim();
    const guestName = String(body.guestName || "Guest").trim();
    if (!phone || !text) return NextResponse.json({ error: "Phone and message text required." }, { status: 400 });
    const res = await handleIncomingWhatsAppMessage({
      hotelId: session.hotelId,
      phone,
      guestName,
      text,
      externalMessageId: body.externalMessageId ? String(body.externalMessageId) : null,
    });
    return NextResponse.json({ ok: true, result: res });
  }

  const phone = String(body.phone || "").trim();
  if (!phone) return NextResponse.json({ error: "Phone is required." }, { status: 400 });

  if (action === "takeover") {
    const takeover = Boolean(body.takeover);
    const norm = normalizePkPhone(phone);
    const logs = await repo.whatsappLogs(session.hotelId);
    const matching = logs.filter((l) => normalizePkPhone(l.phone) === norm);
    for (const l of matching) {
      await repo.setWhatsappTakeover(session.hotelId, l.phone, takeover ? 1 : 0);
    }
    if (matching.length === 0 && takeover) {
      await repo.insertWhatsappLog({
        id: newId(),
        hotelId: session.hotelId,
        reservationId: null,
        phone,
        template: "human_takeover_marker",
        message: "Human takeover enabled before first message.",
        direction: "outbound",
        status: "human_takeover",
        humanTakeover: 1,
        createdAt: nowISO(),
      });
    }
    await audit(session.hotelId, session, `WhatsApp ${takeover ? "human takeover enabled" : "AI automation resumed"} for ${phone}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "reply") {
    const message = String(body.message || "").trim();
    if (!message) return NextResponse.json({ error: "Message is required." }, { status: 400 });
    await sendWhatsAppMessage({
      hotelId: session.hotelId,
      phone,
      template: "human_manual_reply",
      message,
      isHuman: true,
    });
    await audit(session.hotelId, session, `Human WhatsApp reply sent to ${phone}`);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
