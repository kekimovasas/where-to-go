export const EVENT_TIME_ZONE = "Asia/Yekaterinburg";
const TYUMEN_OFFSET = "+05:00";

const dayFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

const timeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: EVENT_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});

export function parseEventDate(value: string): Date | null {
  if (!value) {
    return null;
  }

  // Older records may have a date or datetime without an explicit offset.
  let timestamp = value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    timestamp = value + "T00:00:00" + TYUMEN_OFFSET;
  } else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)) {
    timestamp = value.replace(" ", "T") + TYUMEN_OFFSET;
  }

  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function tyumenDay(date: Date): string {
  return dayFormatter.format(date);
}

export function tyumenTime(date: Date): string {
  return timeFormatter.format(date);
}
