import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { DashboardNav } from "@/components/dashboard-nav";
import { UserSync } from "@/components/user-sync";
import { isBackendConfigured } from "@/lib/config";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isBackendConfigured()) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-12">
        <h1 className="text-2xl font-semibold">Board unavailable</h1>
        <p className="mt-3 text-muted">
          Add Clerk and Convex keys, then sign in to lend or borrow.
        </p>
      </main>
    );
  }

  const { userId } = await auth();
  if (!userId) {
    redirect("/sign-in");
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">
      <UserSync />
      <DashboardNav />
      {children}
    </main>
  );
}
