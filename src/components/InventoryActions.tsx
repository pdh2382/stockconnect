"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  inventoryId: string;
  partName: string;
};

export default function InventoryActions({
  inventoryId,
  partName,
}: Props) {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    if (loading) return;

    const confirmed = window.confirm(
      `${partName}의 재고를 삭제하시겠습니까?\n\n` +
      "삭제된 재고 정보는 복구할 수 없습니다.\n" +
      "공통 부품 정보는 유지됩니다."
    );

    if (!confirmed) return;

    setLoading(true);

    try {
      const { error } = await supabase.rpc(
        "delete_inventory",
        {
          p_inventory_id: inventoryId,
        }
      );

      if (error) {
        console.error(
          "Inventory deletion failed:",
          JSON.stringify(error)
        );

        alert(
          error.code === "P0001"
            ? error.message
            : error.code === "23503" ? "제안이나 거래 기록이 있는 재고는 삭제할 수 없습니다. 거래 가능 수량을 0으로 변경하세요." : "재고 삭제 중 오류가 발생했습니다."
        );

        return;
      }

      router.refresh();

    } catch (err) {
      console.error(err);
      alert("재고 삭제 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-2">

      <Link
        href={`/inventory/${inventoryId}/edit`}
        title="재고 수정"
        aria-label="재고 수정"
        className="rounded-lg border border-border
                   p-2 text-secondary
                   hover:border-primary hover:text-primary"
      >
        <Pencil size={16} />
      </Link>

      <button
        type="button"
        onClick={handleDelete}
        disabled={loading}
        title="재고 삭제"
        aria-label="재고 삭제"
        className="rounded-lg border border-border
                   p-2 text-danger hover:border-danger
                   disabled:opacity-50"
      >
        <Trash2 size={16} />
      </button>

    </div>
  );
}   