function looksUnset(value: string | undefined): boolean {
  if (!value) {
    return true;
  }
  const normalized = value.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized.includes("placeholder") ||
    normalized.includes("your_") ||
    normalized.includes("example")
  );
}

export function getConvexUrl(): string | undefined {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  return looksUnset(url) ? undefined : url;
}

export function getClerkPublishableKey(): string | undefined {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  return looksUnset(key) ? undefined : key;
}

export function isBackendConfigured(): boolean {
  return Boolean(getConvexUrl() && getClerkPublishableKey());
}

export const SAMPLE_PUBLIC_TOOLS = [
  { name: "Cordless drill", category: "power tools" },
  { name: "Hedge trimmer", category: "garden" },
  { name: "Stand mixer", category: "kitchen" },
  { name: "Two-person tent", category: "camping" },
] as const;
