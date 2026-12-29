import { SignUp } from "@clerk/nextjs";
import { isBackendConfigured } from "@/lib/config";

export default function SignUpPage() {
  if (!isBackendConfigured()) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-16 text-center text-muted">
        Sign-up is unavailable until Clerk keys are configured.
      </main>
    );
  }

  return (
    <main className="flex justify-center px-4 py-16">
      <SignUp />
    </main>
  );
}
