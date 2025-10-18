export const DEMO_PROFILE = {
  meds: ["atorvastatin"],
  allergies: ["peanut"],
  goals: ["low-sodium"],
} as const;
export type DemoProfile = typeof DEMO_PROFILE;
