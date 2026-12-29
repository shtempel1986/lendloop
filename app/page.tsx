import { PublicBoard } from "@/components/public-board";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-12">
      <section className="max-w-2xl space-y-4">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">
          Neighborhood tool library
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          LendLoop
        </h1>
        <p className="text-lg text-muted">
          Borrow what you need. Lend what you don&apos;t.
        </p>
        <p className="max-w-xl text-muted">
          See which tools neighbors are sharing. Names and categories stay
          public. Owner details stay private until you sign in.
        </p>
      </section>
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Available tools</h2>
        <PublicBoard />
      </section>
    </main>
  );
}
