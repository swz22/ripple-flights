import { ApiStatus } from "@/components/api-status";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">Ripple</h1>
      <p className="max-w-md text-lg text-muted">
        See how US flight delays start, spread and ripple across the country.
      </p>
      <ApiStatus />
    </main>
  );
}
