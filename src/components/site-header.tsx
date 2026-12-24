import Link from "next/link";
import { Clapperboard } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-black/70 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <Clapperboard className="size-5 text-amber-300" />
          Chitra
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/pricing" className="px-3 py-2 text-zinc-300 hover:text-white">
            Pricing
          </Link>
          {signedIn ? (
            <Button render={<Link href="/dashboard" />}>Open studio</Button>
          ) : (
            <>
              <Button variant="ghost" render={<Link href="/login" />}>
                Log in
              </Button>
              <Button render={<Link href="/signup" />}>Start creating</Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
