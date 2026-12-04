/** Labels + badge colors for call outcomes (shared by list and detail pages). */
export const OUTCOME: Record<string, [string, "green" | "blue" | "amber" | "gray" | "red"]> = {
  order: ["Bestellung", "green"], reservation: ["Reservierung", "blue"], info: ["Auskunft", "gray"], transfer: ["Weitergeleitet", "amber"], abandoned: ["Abgebrochen", "gray"], failed: ["Fehler", "red"],
};

