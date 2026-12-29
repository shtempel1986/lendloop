"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { isBackendConfigured } from "@/lib/config";

function AuthControls() {
  const { isSignedIn } = useAuth();

  if (isSignedIn) {
    return (
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark"
        >
          Open board
        </Link>
        <UserButton />
      </div>
    );
  }

  return (
    <SignInButton mode="modal">
      <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark">
        Sign in to lend or borrow
      </button>
    </SignInButton>
  );
}

export function SiteHeader() {
  const configured = isBackendConfigured();

  return (
    <header className="border-b border-line bg-card/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          LendLoop
        </Link>
        {configured ? (
          <AuthControls />
        ) : (
          <button
            className="cursor-not-allowed rounded-full border border-line bg-[#efe4d2] px-4 py-2 text-sm font-medium text-muted"
            disabled
            title="Add Clerk keys to enable sign-in"
          >
            Sign in to lend or borrow
          </button>
        )}
      </div>
    </header>
  );
}
