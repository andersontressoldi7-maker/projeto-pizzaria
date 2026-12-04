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

/** Aberto neste dia da semana e minuto do dia? Considera expediente que passa da meia-noite. */
function openState(settings: ShopSettings, weekday: number, minute: number) {
  const today = settings.hours.find((entry) => entry.weekday === weekday);
  const yesterday = settings.hours.find((entry) => entry.weekday === (weekday + 6) % 7);
  const todayOpen = minutes(today?.opensAt ?? null);
  const todayClose = minutes(today?.closesAt ?? null);
  const yesterdayOpen = minutes(yesterday?.opensAt ?? null);
  const yesterdayClose = minutes(yesterday?.closesAt ?? null);
  const inToday = Boolean(today?.enabled && todayOpen >= 0 && (
    todayClose > todayOpen ? minute >= todayOpen && minute < todayClose : minute >= todayOpen
  ));
  const fromYesterday = Boolean(yesterday?.enabled && yesterdayClose >= 0 && yesterdayClose < yesterdayOpen && minute < yesterdayClose);
  return { inToday, fromYesterday };
}

export function storeStatus(settings: ShopSettings, now = new Date()) {
  const configured = settings.hours.some((entry) => entry.enabled && entry.opensAt && entry.closesAt);
  if (!configured) return { open: false, configured: false, text: "Horários ainda não configurados" };
  if (settings.paused) return { open: false, configured: true, text: "Pedidos pausados pela loja" };

  const clock = localClock(now, settings.timezone);
  const { inToday, fromYesterday } = openState(settings, clock.weekday, clock.minute);
  const today = settings.hours.find((entry) => entry.weekday === clock.weekday);
  const yesterday = settings.hours.find((entry) => entry.weekday === (clock.weekday + 6) % 7);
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

export type FirstPickup = { at: Date; sameShift: boolean };

/**
 * RF10: primeiro horário possível de retirada. É o pedido + preparo, desde que a
 * loja siga aberta até lá (o minuto do fechamento já não vale). Se fechar antes,
 * ou se estiver fechada agora, conta o preparo a partir da próxima abertura.
 * sameShift = dá para preparar no expediente atual ("o quanto antes").
 * Anda minuto a minuto no relógio da loja; supõe fuso sem horário de verão nos
 * próximos 8 dias (São Paulo não tem desde 2019).
 */
export function firstPickupTime(settings: ShopSettings, now = new Date()): FirstPickup | null {
  if (settings.paused || !settings.hours.some((entry) => entry.enabled && entry.opensAt && entry.closesAt)) return null;
  const base = Math.ceil(now.getTime() / 60_000) * 60_000;
  const start = localClock(new Date(base), settings.timezone);
  const startsAt = minutes(settings.pickupStartsAt);
  let readyAt: number | null = null;
  let crossedClosed = false;
  for (let step = 0; step <= 8 * 1440; step++) {
    const total = start.minute + step;
    const weekday = (start.weekday + Math.floor(total / 1440)) % 7;
    const minute = total % 1440;
    const { inToday, fromYesterday } = openState(settings, weekday, minute);
    if (!inToday && !fromYesterday) { readyAt = null; crossedClosed = true; continue; }
    readyAt ??= step + settings.preparationMinutes;
    const pickupWindowOk = startsAt < 0 || minute >= startsAt || minute < DAWN_ENDS_AT;
    if (step >= readyAt && pickupWindowOk) return { at: new Date(base + step * 60_000), sameShift: !crossedClosed };
  }
  return null;
}

const shortWeekdays = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "hoje às 20:00", "amanhã às 18:40", "sábado às 18:40" no relógio da loja. */
export function describePickup(at: Date, settings: ShopSettings, now = new Date()) {
  const time = new Intl.DateTimeFormat("pt-BR", { timeZone: settings.timezone, hour: "2-digit", minute: "2-digit" }).format(at);
  const days = Math.round((Date.parse(localDay(at, settings.timezone)) - Date.parse(localDay(now, settings.timezone))) / 86_400_000);
  const day = days === 0 ? "hoje" : days === 1 ? "amanhã" : shortWeekdays[localClock(at, settings.timezone).weekday];
  return `${day} às ${time}`;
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
