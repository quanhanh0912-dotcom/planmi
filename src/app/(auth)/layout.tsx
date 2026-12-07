import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { AuthIllustration } from "@/components/auth/illustration";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="w-fit">
          <Logo />
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-center text-xs text-muted-fg">© {new Date().getFullYear()} Planmi · Plan your day. Grow your way.</p>
      </div>
      <div className="relative hidden overflow-hidden bg-secondary lg:block">
        <AuthIllustration />
      </div>
    </div>
  );
}
