export type HkLang = "ur-Latn" | "ur" | "en";

export const HK_LABELS: Record<
  HkLang,
  {
    title: string;
    subtitle: string;
    staffActive: string;
    switchStaff: string;
    sharedPool: string;
    claimRoom: string;
    assignedTo: string;
    alertsTitle: string;
    offlineBadge: string;
    tabs: { board: string; maintenance: string; lostFound: string; report: string };
    status: Record<"dirty" | "cleaning" | "clean" | "inspected", string>;
    taskType: Record<"checkout_clean" | "arrival_prep" | "stayover" | "vacant_dirty" | "ready", string>;
    actions: {
      startClean: string;
      markClean: string;
      markInspected: string;
      markDirty: string;
      reportMaint: string;
      logLost: string;
    };
    outOfOrder: string;
  }
> = {
  "ur-Latn": {
    title: "Housekeeping Board",
    subtitle: "Kamron ki safai — seedha Front Desk tak",
    staffActive: "Kaam kar rahe hain",
    switchStaff: "Staff Badlein (PIN)",
    sharedPool: "Koi bhi le sakta hai",
    claimRoom: "Main Saaf Karunga",
    assignedTo: "Zimmedar",
    alertsTitle: "Front Desk Alert — Check Karein",
    offlineBadge: "Offline — Internet aanay par sync hoga",
    tabs: { board: "Kamray", maintenance: "Maintenance", lostFound: "Khoya / Mila", report: "Aaj ki Report" },
    status: {
      dirty: "Ganda (Dirty)",
      cleaning: "Safai Jari",
      clean: "Saaf (Clean)",
      inspected: "Inspected (Ready)",
    },
    taskType: {
      checkout_clean: "Checkout Safai (Pehle)",
      arrival_prep: "Aaj Mehmaan Aayenge",
      stayover: "Stayover Service",
      vacant_dirty: "Khali Ganda Kamra",
      ready: "Tayyar",
    },
    actions: {
      startClean: "Safai Shuru",
      markClean: "Saaf Ho Gaya",
      markInspected: "Inspect & Ready",
      markDirty: "Ganda Mark Karein",
      reportMaint: "Kharabi Report",
      logLost: "Cheez Mili",
    },
    outOfOrder: "Band (Maintenance)",
  },
  ur: {
    title: "ہاؤس کیپنگ بورڈ",
    subtitle: "کمروں کی صفائی — فوری فرنٹ ڈیسک اپڈیٹ",
    staffActive: "موجودہ اسٹاف",
    switchStaff: "اسٹاف تبدیل کریں (PIN)",
    sharedPool: "مشترکہ پول",
    claimRoom: "میں صاف کروں گا",
    assignedTo: "ذمہ دار",
    alertsTitle: "فرنٹ ڈیسک الرٹ",
    offlineBadge: "آف لائن — انٹرنیٹ پر سنک ہوگا",
    tabs: { board: "کمرے", maintenance: "مرمت", lostFound: "گمشدہ اشیاء", report: "آج کی رپورٹ" },
    status: {
      dirty: "گندا",
      cleaning: "صفائی جاری",
      clean: "صاف",
      inspected: "معائنہ شدہ (تیار)",
    },
    taskType: {
      checkout_clean: "چیک آؤٹ صفائی",
      arrival_prep: "آج آمد",
      stayover: "قیام سروس",
      vacant_dirty: "خالی گندا کمرہ",
      ready: "تیار",
    },
    actions: {
      startClean: "صفائی شروع",
      markClean: "صاف ہوگیا",
      markInspected: "معائنہ مکمل",
      markDirty: "گندا نشان",
      reportMaint: "خرابی رپورٹ",
      logLost: "چیز ملی",
    },
    outOfOrder: "بند (مرمت)",
  },
  en: {
    title: "Housekeeping Board",
    subtitle: "Instant room status to Front Desk",
    staffActive: "On shift",
    switchStaff: "Switch Staff (PIN)",
    sharedPool: "Shared pool",
    claimRoom: "Claim Room",
    assignedTo: "Assigned",
    alertsTitle: "Front Desk Disagreement Alerts",
    offlineBadge: "Offline — queued to sync",
    tabs: { board: "Rooms", maintenance: "Maintenance", lostFound: "Lost & Found", report: "Daily Report" },
    status: {
      dirty: "Dirty",
      cleaning: "Cleaning",
      clean: "Clean",
      inspected: "Inspected",
    },
    taskType: {
      checkout_clean: "Checkout Clean (First)",
      arrival_prep: "Today Arrival",
      stayover: "Stayover Service",
      vacant_dirty: "Vacant Dirty",
      ready: "Ready",
    },
    actions: {
      startClean: "Start Cleaning",
      markClean: "Mark Clean",
      markInspected: "Inspect & Release",
      markDirty: "Mark Dirty",
      reportMaint: "Report Issue",
      logLost: "Lost & Found",
    },
    outOfOrder: "Out of Order",
  },
};
