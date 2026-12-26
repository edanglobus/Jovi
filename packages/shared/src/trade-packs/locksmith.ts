// Locksmith pack. Its questions are optional, so none stops a job (B738); the owner may change that. Durations are starting guesses; prices are left to the owner.
// Spec: agent-os/specs/2026-12-13-1900-owner-onboarding
import { otherJobType } from "./job-type";
import type { TradePack } from "./pack-schema";
import type { FieldDefinition } from "./schema";

const vehicle: FieldDefinition[] = [
  { key: "vehicle_make", label: "Vehicle make", type: "text", required: false },
  { key: "vehicle_model", label: "Vehicle model", type: "text", required: false },
  { key: "vehicle_year", label: "Vehicle year", type: "number", required: false },
];
const lockCount: FieldDefinition = {
  key: "lock_count",
  label: "Number of locks",
  type: "number",
  required: false,
};
const noPrice = { priceMinCents: null, priceMaxCents: null };

export const locksmithPack = {
  key: "locksmith",
  name: "Locksmith",
  icon: "key",
  jobTypes: [
    {
      key: "house_lockout",
      name: "House lockout",
      icon: "home",
      durationMinutes: 30,
      ...noPrice,
      fields: [],
    },
    {
      key: "car_lockout",
      name: "Car lockout",
      icon: "car",
      durationMinutes: 30,
      ...noPrice,
      fields: vehicle,
    },
    {
      key: "business_lockout",
      name: "Business lockout",
      icon: "building",
      durationMinutes: 45,
      ...noPrice,
      fields: [],
    },
    {
      key: "rekey",
      name: "Rekey",
      icon: "key",
      durationMinutes: 60,
      ...noPrice,
      fields: [lockCount],
    },
    {
      key: "lock_change",
      name: "Lock change or install",
      icon: "lock",
      durationMinutes: 60,
      ...noPrice,
      fields: [lockCount],
    },
    {
      key: "car_key",
      name: "Car key",
      icon: "car-key",
      durationMinutes: 60,
      ...noPrice,
      fields: vehicle,
    },
    {
      key: "safe_opening",
      name: "Safe opening",
      icon: "safe",
      durationMinutes: 90,
      ...noPrice,
      fields: [],
    },
    otherJobType,
  ],
} satisfies TradePack;
