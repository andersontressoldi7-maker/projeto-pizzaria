import type { ShopSettings } from "./shop-types";

const weekdays = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function minutes(value: string | null): number {
  if (!value) return -1;
  const [hour = "0", minute = "0"] = value.split(":");
  return Number(hour) * 60 + Number(minute);
}

function localClock(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(part("weekday"));
  return { weekday, minute: Number(part("hour")) * 60 + Number(part("minute")) };
}

export function storeStatus(settings: ShopSettings, now = new Date()) {
  const configured = settings.hours.some((entry) => entry.enabled && entry.opensAt && entry.closesAt);
  if (!configured) return { open: false, configured: false, text: "Horários ainda não configurados" };
  if (settings.paused) return { open: false, configured: true, text: "Pedidos pausados pela loja" };

  const clock = localClock(now, settings.timezone);
  const today = settings.hours.find((entry) => entry.weekday === clock.weekday);
  const yesterday = settings.hours.find((entry) => entry.weekday === (clock.weekday + 6) % 7);
  const todayOpen = minutes(today?.opensAt ?? null);
  const todayClose = minutes(today?.closesAt ?? null);
  const yesterdayOpen = minutes(yesterday?.opensAt ?? null);
  const yesterdayClose = minutes(yesterday?.closesAt ?? null);
  const inToday = Boolean(today?.enabled && todayOpen >= 0 && (
    todayClose > todayOpen ? clock.minute >= todayOpen && clock.minute < todayClose : clock.minute >= todayOpen
  ));
  const fromYesterday = Boolean(yesterday?.enabled && yesterdayClose >= 0 && yesterdayClose < yesterdayOpen && clock.minute < yesterdayClose);
  if (inToday || fromYesterday) {
    const closing = fromYesterday ? yesterday?.closesAt : today?.closesAt;
    const pickup = settings.pickupStartsAt ? ` · retirada a partir das ${settings.pickupStartsAt.slice(0, 5)}` : "";
    return { open: true, configured: true, text: `Aberto agora · fecha às ${closing?.slice(0, 5)}${pickup}` };
  }

  for (let offset = 0; offset < 7; offset++) {
    const day = settings.hours.find((entry) => entry.weekday === (clock.weekday + offset) % 7);
    if (!day?.enabled || !day.opensAt) continue;
    if (offset === 0 && minutes(day.opensAt) <= clock.minute) continue;
    const when = offset === 0 ? "hoje" : offset === 1 ? "amanhã" : weekdays[day.weekday];
    return { open: false, configured: true, text: `Fechado agora · abre ${when} às ${day.opensAt.slice(0, 5)}` };
  }
  return { open: false, configured: true, text: "Fechado agora" };
}

const UNAVAILABLE = "Horário não disponível!";
const OUT_OF_HOURS_ORDER = "Fora do horário de funcionamento: a loja precisa confirmar esta encomenda.";
const DAWN_ENDS_AT = 6 * 60; // 00:00–05:59 é madrugada

function localDay(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export type PickupCheck = { status: "ok" | "encomenda" | "indisponivel"; message: string };

/**
 * Regra única de retirada agendada (usada no checkout e no servidor):
 * madrugada nunca; dentro do expediente ok; fora do expediente só como
 * encomenda para outro dia, com aviso.
 */
export function checkPickupTime(settings: ShopSettings, pickupAt: Date, now = new Date()): PickupCheck {
  const time = pickupAt.getTime();
  if (Number.isNaN(time)) return { status: "indisponivel", message: "Informe um dia e horário de retirada válido." };
  if (time < now.getTime() + settings.preparationMinutes * 60_000) {
    return { status: "indisponivel", message: `Escolha um horário com pelo menos ${settings.preparationMinutes} min de preparo.` };
  }
  if (time > now.getTime() + 30 * 86_400_000) return { status: "indisponivel", message: "Escolha uma retirada dentro de 30 dias." };
  if (localClock(pickupAt, settings.timezone).minute < DAWN_ENDS_AT) return { status: "indisponivel", message: UNAVAILABLE };
  if (storeStatus(settings, pickupAt).open) return { status: "ok", message: "" };
  if (localDay(pickupAt, settings.timezone) === localDay(now, settings.timezone)) return { status: "indisponivel", message: UNAVAILABLE };
  return { status: "encomenda", message: OUT_OF_HOURS_ORDER };
}

export function shopLocalDateTimeToIso(value: string, timezone: string): string {
  const naive = new Date(`${value}:00Z`);
  if (Number.isNaN(naive.getTime())) throw new Error("Informe um dia e horário de retirada válido.");
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(naive);
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value ?? 0);
  const zonedAsUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return new Date(naive.getTime() - (zonedAsUtc - naive.getTime())).toISOString();
}
