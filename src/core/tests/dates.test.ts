import { expect, test } from "vitest";
import { calendarDate } from "../dates.ts";

test("a calendar date is the local day as YYYY-MM-DD", () => {
  expect(calendarDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  expect(calendarDate(new Date(2026, 11, 31, 0, 0))).toBe("2026-12-31");
});
