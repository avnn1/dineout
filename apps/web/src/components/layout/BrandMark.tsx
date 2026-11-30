import { cn } from "../../lib/utils";

/** DineOut logo: a fork, spoon, and knife in one mark. */
export function BrandMark({
  className,
  iconClassName,
}: {
  className?: string;
  iconClassName?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground",
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className={cn("h-4 w-4", iconClassName)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M7 3v8a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3" strokeLinecap="round" />
        <path d="M7 7h4M9 13v8" strokeLinecap="round" />
        <path d="M17 3c-1.6 1.2-2.4 3-2.4 5.4 0 1.6.8 2.6 2.4 2.6s2.4-1 2.4-2.6C19.4 6 18.6 4.2 17 3Z" />
        <path d="M17 11v10" strokeLinecap="round" />
      </svg>
    </span>
  );
}
