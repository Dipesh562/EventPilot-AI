import { addDaysToDate, getTodayInIndia } from "./date";
import type { EventInput } from "./schema";

export interface EventPreset {
  id: string;
  label: string;
  summary: string;
  buildInput: (today?: string) => EventInput;
}

/** Builds the four one-click demo event presets relative to IST today. */
export function getEventPresets(today: string = getTodayInIndia()): EventPreset[] {
  return [
    {
      id: "techfest",
      label: "TechFest",
      summary: "300 guests · ₹50,000 · 8 coordinators",
      buildInput: (baseToday = today): EventInput => ({
        eventType: "College TechFest",
        eventDate: addDaysToDate(baseToday, 14),
        budget: 50000,
        guestCount: 300,
        coordinatorCount: 8,
        startTime: "10:00",
        durationHours: 6,
        foodFloorPerGuest: 80,
        notes: "Includes keynote, coding contest, and demo stalls in two seminar halls.",
      }),
    },
    {
      id: "workshop",
      label: "Workshop",
      summary: "80 guests · ₹15,000 · 3 coordinators",
      buildInput: (baseToday = today): EventInput => ({
        eventType: "Hands-on Design & AI Workshop",
        eventDate: addDaysToDate(baseToday, 10),
        budget: 15000,
        guestCount: 80,
        coordinatorCount: 3,
        startTime: "10:00",
        durationHours: 6,
        foodFloorPerGuest: 80,
        notes: "Single auditorium with projector, Wi-Fi backup, tea breaks, and certificates.",
      }),
    },
    {
      id: "birthday",
      label: "Birthday",
      summary: "50 guests · ₹25,000 · 2 coordinators",
      buildInput: (baseToday = today): EventInput => ({
        eventType: "Family Birthday Party",
        eventDate: addDaysToDate(baseToday, 7),
        budget: 25000,
        guestCount: 50,
        coordinatorCount: 2,
        startTime: "17:00",
        durationHours: 4,
        foodFloorPerGuest: 80,
        notes: "Family-friendly evening celebration with cake cutting, music, and games.",
      }),
    },
    {
      id: "tight-budget",
      label: "Tight budget",
      summary: "300 guests · ₹15,000 · 8 coordinators",
      buildInput: (baseToday = today): EventInput => ({
        eventType: "College TechFest",
        eventDate: addDaysToDate(baseToday, 14),
        budget: 15000,
        guestCount: 300,
        coordinatorCount: 8,
        startTime: "10:00",
        durationHours: 6,
        foodFloorPerGuest: 80,
        notes: "High turnout expected with strict ₹15,000 cap.",
      }),
    },
  ];
}

