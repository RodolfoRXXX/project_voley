import Link from "next/link";

export function PersonRequiredNotice({ message }: { message: string }) {
  return <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
    <p>{message}</p>
    <Link className="mt-2 inline-flex min-h-11 cursor-pointer items-center font-semibold text-orange-800 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500" href="/profile/person">Completar ficha personal</Link>
  </section>;
}
