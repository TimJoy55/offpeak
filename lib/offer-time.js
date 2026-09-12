const localDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function localKey(date) {
  const part = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}T${part(date.getHours())}:${part(date.getMinutes())}`;
}

// datetime-local has no offset. Reject skipped and repeated wall-clock times before choosing an instant.
export function localDateTimeToUtcIso(value) {
  if (typeof value !== "string" || !localDateTime.test(value)) throw new Error("Choose a complete local date and time.");
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || localKey(instant) !== value) throw new Error("Choose a valid local date and time.");

  for (let minutes = -180; minutes <= 180; minutes += 1) {
    if (minutes && localKey(new Date(instant.getTime() + minutes * 60_000)) === value) {
      throw new Error("Choose a time outside your device timezone's daylight-saving change.");
    }
  }

  return instant.toISOString();
}
