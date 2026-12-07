import { cn } from "../../lib/utils";

export function BrandMark({
  className,
}: {
  className?: string;
  iconClassName?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-8 w-8 shrink-0 overflow-hidden rounded-full border border-border bg-card",
        className,
      )}
    >
      <img
        src="/logo.webp"
        alt=""
        className="h-full w-full object-cover"
      />
    </span>
  );
}
