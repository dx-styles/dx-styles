const formatter = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

/** `2026-12-02` as "December 2, 2026", the same in every time zone. */
export const formatDate = (date: string): string => formatter.format(new Date(`${date}T00:00:00Z`));
