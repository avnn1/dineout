import { useEffect, useMemo, useState } from "react";
import { Lock, Minus, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { ITEM_TYPE_LABEL, type ItemType, type MyOrderResponse } from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/form";
import { Badge } from "../../../components/ui/badge";
import { useSubmitOrder } from "../queries";
import { errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";
import { formatDate, cn } from "../../../lib/utils";

interface Row {
  key: string;
  itemType: ItemType;
  name: string;
  qty: number;
  note: string;
}

const newRow = (itemType: ItemType): Row => ({
  key: crypto.randomUUID(),
  itemType,
  name: "",
  qty: 1,
  note: "",
});

function rowsFromOrder(myOrder: MyOrderResponse | undefined, itemType: ItemType): Row[] {
  const items = (myOrder?.order?.items ?? []).filter((item) => item.itemType === itemType);
  if (items.length === 0) return [newRow(itemType)];
  return items.map((item) => ({
    key: item.id,
    itemType,
    name: item.name,
    qty: item.qty,
    note: item.note ?? "",
  }));
}

export function OrderForm({
  voteId,
  myOrder,
  disabled,
  onSaved,
}: {
  voteId: string;
  myOrder: MyOrderResponse | undefined;
  disabled: boolean;
  onSaved?: () => void;
}) {
  const [food, setFood] = useState<Row[]>([newRow("food")]);
  const [drink, setDrink] = useState<Row[]>([newRow("drink")]);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mutation = useSubmitOrder(voteId);

  const savedOrder = myOrder?.order ?? null;

  useEffect(() => {
    if (!myOrder) return;
    setFood(rowsFromOrder(myOrder, "food"));
    setDrink(rowsFromOrder(myOrder, "drink"));
  }, [myOrder]);

  const filled = useMemo(
    () => [...food, ...drink].filter((row) => row.name.trim().length > 0),
    [food, drink],
  );

  const updateRow = (
    type: ItemType,
    key: string,
    patch: Partial<Pick<Row, "name" | "qty" | "note">>,
  ) => {
    const setter = type === "food" ? setFood : setDrink;
    setter((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const addRow = (type: ItemType) => {
    const setter = type === "food" ? setFood : setDrink;
    setter((prev) => [...prev, newRow(type)]);
  };

  const removeRow = (type: ItemType, key: string) => {
    const setter = type === "food" ? setFood : setDrink;
    setter((prev) => {
      const next = prev.filter((row) => row.key !== key);
      return next.length ? next : [newRow(type)];
    });
  };

  const cancelEdit = () => {
    setFood(rowsFromOrder(myOrder, "food"));
    setDrink(rowsFromOrder(myOrder, "drink"));
    setError(null);
    setIsEditing(false);
  };

  const submit = () => {
    setError(null);
    if (filled.length === 0) {
      setError("Add at least one item");
      return;
    }
    mutation.mutate(
      filled.map((row) => ({
        itemType: row.itemType,
        name: row.name.trim(),
        qty: row.qty,
        note: row.note.trim() || undefined,
      })),
      {
        onSuccess: () => {
          setIsEditing(false);
          toast("Order saved", {
            description: "Your order is locked. Click Edit order if you want to change it.",
            variant: "success",
          });
          onSaved?.();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  if (savedOrder && !isEditing) {
    return (
      <div className="space-y-4">
        <div className="rounded-md border border-border bg-muted/20">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="text-[13px] font-semibold">Your order</span>
            <Badge variant="success">
              <Lock className="h-3 w-3" /> Locked
            </Badge>
          </div>
          <div className="divide-y divide-border">
            {(["food", "drink"] as const).map((type) => {
              const items = savedOrder.items.filter((item) => item.itemType === type);
              if (items.length === 0) return null;
              return (
                <div key={type} className="px-3 py-2.5">
                  <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                    {ITEM_TYPE_LABEL[type]}
                  </p>
                  <ul className="mt-1 space-y-1 text-[13px]">
                    {items.map((item) => (
                      <li key={item.id}>
                        <span className="nums font-medium">{item.qty}×</span> {item.name}
                        {item.note ? (
                          <span className="text-muted-foreground"> — {item.note}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="text-2xs text-muted-foreground">
            Last updated {formatDate(savedOrder.updatedAt)} ·{" "}
            <span className="nums">
              {savedOrder.items.length} {savedOrder.items.length === 1 ? "item" : "items"}
            </span>
          </div>
          {!disabled ? (
            <Button type="button" variant="outline" onClick={() => setIsEditing(true)}>
              <Pencil className="h-4 w-4" /> Edit order
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-2">
        <ItemSection
          title="Food"
          rows={food}
          disabled={disabled}
          onChange={(key, patch) => updateRow("food", key, patch)}
          onAdd={() => addRow("food")}
          onRemove={(key) => removeRow("food", key)}
        />
        <ItemSection
          title="Drinks"
          rows={drink}
          disabled={disabled}
          onChange={(key, patch) => updateRow("drink", key, patch)}
          onAdd={() => addRow("drink")}
          onRemove={(key) => removeRow("drink", key)}
        />
      </div>

      {error ? <p className="text-[13px] text-destructive">{error}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <div className="text-2xs text-muted-foreground">
          {savedOrder ? (
            <>
              Last updated {formatDate(savedOrder.updatedAt)} ·{" "}
              <span className="nums">{filled.length} {filled.length === 1 ? "item" : "items"}</span>
            </>
          ) : (
            <span className="nums">{filled.length} {filled.length === 1 ? "item" : "items"} ready to save</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {savedOrder ? (
            <Button type="button" variant="outline" onClick={cancelEdit} disabled={mutation.isPending}>
              Cancel
            </Button>
          ) : null}
          <Button onClick={submit} loading={mutation.isPending} disabled={disabled}>
            <Save className="h-4 w-4" /> {savedOrder ? "Update order" : "Save order"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ItemSection({
  title,
  rows,
  disabled,
  onChange,
  onAdd,
  onRemove,
}: {
  title: string;
  rows: Row[];
  disabled: boolean;
  onChange: (key: string, patch: Partial<Pick<Row, "name" | "qty" | "note">>) => void;
  onAdd: () => void;
  onRemove: (key: string) => void;
}) {
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-[13px] font-semibold">{title}</span>
        <Badge variant="outline">
          {rows.filter((r) => r.name.trim()).length}{" "}
          {rows.filter((r) => r.name.trim()).length === 1 ? "item" : "items"}
        </Badge>
      </div>
      <div className="space-y-2.5 p-3">
        {rows.map((row) => (
          <div key={row.key} className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Input
                placeholder={`${title === "Food" ? "Food" : "Drink"} name`}
                value={row.name}
                disabled={disabled}
                onChange={(event) => onChange(row.key, { name: event.target.value })}
              />
              <div className="flex h-10 shrink-0 items-center rounded-md border border-input bg-card">
                <button
                  type="button"
                  className="px-2 text-muted-foreground disabled:opacity-40"
                  onClick={() => onChange(row.key, { qty: Math.max(1, row.qty - 1) })}
                  disabled={disabled || row.qty <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="nums w-6 text-center text-[13px] font-medium">{row.qty}</span>
                <button
                  type="button"
                  className="px-2 text-muted-foreground disabled:opacity-40"
                  onClick={() => onChange(row.key, { qty: Math.min(99, row.qty + 1) })}
                  disabled={disabled || row.qty >= 99}
                  aria-label="Increase quantity"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
              <button
                type="button"
                className={cn(
                  "shrink-0 rounded p-2 text-muted-foreground hover:text-destructive",
                  disabled && "pointer-events-none opacity-40",
                )}
                onClick={() => onRemove(row.key)}
                aria-label="Remove item"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <Input
              className="h-8 text-[13px]"
              placeholder="Note (optional) — e.g. no chili sauce"
              value={row.note}
              disabled={disabled}
              onChange={(event) => onChange(row.key, { note: event.target.value })}
            />
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" onClick={onAdd} disabled={disabled} className="w-full">
          <Plus className="h-3.5 w-3.5" /> Add {title === "Food" ? "food" : "drink"}
        </Button>
      </div>
    </div>
  );
}
