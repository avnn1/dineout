import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";

export interface TabItem {
  value: string;
  label: string;
  count?: number;
}

export function Tabs({
  items,
  value,
  onChange,
  className,
}: {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ x: number; w: number; ready: boolean }>({
    x: 0,
    w: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const activeBtn = btnRefs.current[value];
    const listEl = listRef.current;
    if (!activeBtn || !listEl) return;
    setIndicator({
      x: activeBtn.offsetLeft,
      w: activeBtn.offsetWidth,
      ready: true,
    });
  }, [value, items.length]);

  return (
    <div
      ref={listRef}
      className={cn(
        "no-scrollbar relative flex gap-1 overflow-x-auto border-b border-border",
        className,
      )}
      role="tablist"
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              btnRefs.current[item.value] = el;
            }}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "relative z-10 min-h-[44px] whitespace-nowrap px-3.5 py-2.5 text-[13px] font-medium transition-colors duration-150",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
            {typeof item.count === "number" ? (
              <span
                className={cn(
                  "nums ml-1.5 rounded px-1.5 py-0.5 text-2xs transition-colors duration-150",
                  active ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground",
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
      {indicator.ready ? (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 h-0.5 origin-left bg-primary"
          style={{
            width: `${indicator.w}px`,
            transform: `translateX(${indicator.x}px)`,
            transition: "transform 240ms cubic-bezier(0.65, 0, 0.35, 1), width 240ms cubic-bezier(0.65, 0, 0.35, 1)",
          }}
        />
      ) : null}
    </div>
  );
}
