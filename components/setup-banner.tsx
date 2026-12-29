import { isBackendConfigured } from "@/lib/config";

export function SetupBanner() {
  if (isBackendConfigured()) {
    return null;
  }

  return (
    <div className="border-b border-line bg-[#f3e2c4] px-4 py-3 text-sm text-foreground">
      Clerk and Convex keys are not configured yet. The public board shows sample
      tools until you add the values from <code>.env.example</code>.
    </div>
  );
}
