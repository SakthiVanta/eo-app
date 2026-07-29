import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col items-center justify-center gap-8 bg-muted/30 px-4 py-12">
      <div className="flex items-center gap-2">
        <Image src="/logo.svg" alt="" width={32} height={32} className="rounded-md" />
        <span className="font-mono text-sm font-semibold tracking-tight">Engineer OS</span>
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
