// The pricing contract as numbers: what each tier is, what it allows and the id
// its checkout is bought with. Pages and the Worker read these, so a price is
// written once.
export type Tier = {
  id: string;
  name: string;
  monthly: number;
  annual: number | null;
  monthlyId: string;
  annualId: string | null;
  oncePrice?: number;
  unit: string;
  pages: string;
  blurb: string;
  features: string[];
  recommended?: boolean;
  free?: boolean;
  pass?: boolean;
};

/** Pages of one score the free plan reads on the visitor's device (the free tier's limit). */
export const FREE_PAGE_LIMIT = 12;

export const TIERS: Tier[] = [
  {
    id: "free",
    name: "Free",
    monthly: 0,
    annual: null,
    monthlyId: "free",
    annualId: null,
    unit: "",
    pages: "12 pages per score, read on your device",
    blurb: "For one score, read on your own machine with nothing to pay.",
    features: [
      "Up to 12 pages per score, read on your device",
      "Play the draft and export a MIDI file, no sign-in",
      "No account and no card to read a score",
    ],
    free: true,
  },
  {
    id: "pro",
    name: "Pro",
    monthly: 9.99,
    annual: 99,
    monthlyId: "pro",
    annualId: "pro-annual",
    unit: "a month",
    pages: "120 cloud pages a month",
    blurb: "For a musician sending a full sheet music PDF each month.",
    features: [
      "120 cloud pages a month, reset monthly",
      "The cloud reading runs both engines and keeps the better one",
      "MusicXML beside the MIDI file",
      "Batch up to 10 scores at a time",
    ],
    recommended: true,
  },
  {
    id: "studio",
    name: "Studio",
    monthly: 19.99,
    annual: 199,
    monthlyId: "studio",
    annualId: "studio-annual",
    unit: "a month",
    pages: "260 cloud pages a month",
    blurb: "For a studio or a band library turning over many scores.",
    features: [
      "260 cloud pages a month, reset monthly",
      "The cloud reading runs both engines and keeps the better one",
      "MusicXML beside the MIDI file",
      "Batch up to 40 scores at a time",
    ],
  },
  {
    id: "pass",
    name: "48-Hour Pass",
    monthly: 0,
    annual: null,
    monthlyId: "pass",
    annualId: null,
    oncePrice: 4.99,
    unit: "once",
    pages: "60 cloud pages over 48 hours",
    blurb: "For one score you have to finish this week.",
    features: [
      "60 cloud pages inside 48 hours",
      "Paid once, no renewal",
      "Ends by itself after 48 hours",
    ],
    pass: true,
  },
];

export const PAID_TIERS = TIERS.filter((tier) => !tier.free);
export const ENTRY_TIER = TIERS.find((tier) => tier.id === "pro") ?? PAID_TIERS[0];

export function priceOf(tier: Tier, period: "monthly" | "annual"): number {
  if (tier.oncePrice !== undefined) return tier.oncePrice;
  return period === "annual" && tier.annual !== null ? tier.annual : tier.monthly;
}

export function annualMonthlyEquivalent(tier: Tier): number | null {
  return tier.annual === null ? null : Math.round((tier.annual / 12) * 100) / 100;
}

export function annualSavingPct(tier: Tier): number | null {
  if (tier.annual === null) return null;
  return Math.round((1 - tier.annual / (tier.monthly * 12)) * 100);
}

export function tierById(id: string): Tier | undefined {
  return TIERS.find(
    (tier) => tier.id === id || tier.monthlyId === id || tier.annualId === id,
  );
}

export function money(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}
