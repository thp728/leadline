// Calendar dates (ADR-0007): a Next action, `--until` or a Move's date is a
// `YYYY-MM-DD` string in the user's local day. No date library.
import { z } from "zod";

/** The local calendar day of `date`, as `YYYY-MM-DD`. */
export function calendarDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A calendar date as stored and as given on the command line, `YYYY-MM-DD`. */
export const CalendarDateSchema = z.iso.date();
