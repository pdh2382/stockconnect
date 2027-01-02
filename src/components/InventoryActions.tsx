"use client";
import { notifySuccess } from "./ActionNotice";

import Link from "next/link";
import ConfirmDialog from "./ConfirmDialog";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Action = "delete" | "archive" | "restore";
const choices = {
  delete: ["재고를 삭제하시겠습니까?", "삭제 가능 · 삭제하면 일반 및 보관 목록에서 제거되며 복원할 수 없습니다. 과거 거래 기록은 보존됩니다.", "재고를 삭제했습니다."],
  archive: ["재고를 보관하시겠습니까?", "보유 수량과 이력을 유지합니다. 거래 가능 수량은 0개가 되며 판매와 대여가 중단됩니다.", "재고를 보관했습니다."],
  restore: ["재고를 복원하시겠습니까?", "복원 후 수정 화면에서 거래 가능 수량과 판매·대여 조건을 직접 설정하세요.", "재고를 복원했습니다."],
};

export default function InventoryActions({inventoryId, partId, revision, archived, quantity, flags, summary}: {
  inventoryId:string;
  partId:string;
  revision:string;
  archived:boolean;
  quantity:number;
  flags?: {busy:boolean; history:boolean; reason?:string};
  summary:string;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [review, setReview] = useState<{action:Action; revision:string; summary:string} | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const blocked = !flags ? "상태 조회 실패" : flags.busy ? flags.reason || "진행 거래·제안 있음" : "";
  const reason = blocked || (quantity ? "전체 보유 수량이 0개여야 삭제 가능" : "");
  function open(choice:Action) {
    setError("");
    setReview({action:choice,revision,summary});
  }
  async function submit() {
    if (!review || sending.current) return;
    const {action,revision}=review;
    sending.current = true;
    setLoading(true);
    setError("");
    try {
      const {error} = await createClient().rpc("manage_inventory", {
        p_inventory_id:inventoryId, p_revision:revision, p_action:action,
      });
      if (error) {
        setError(error.code==="P0001" ? error.message : error.code==="23503" ?
          "거래 또는 제안 이력이 있어 삭제할 수 없습니다." : "처리하지 못했습니다. 목록과 권한을 확인하세요.");
        return;
      }
      notifySuccess(choices[action][2]);
      setReview(null);
      startRefresh(()=>router.refresh());
    } catch {
      setError("결과를 확인할 수 없습니다. 다시 시도하기 전에 목록을 확인하세요.");
    } finally {
      sending.current=false;
      setLoading(false);
    }
  }

  return <div className="min-w-36 text-sm">
    {review && <ConfirmDialog title={choices[review.action][0]} details={review.summary+"\n"+choices[review.action][1]}
      danger={review.action!=="restore"} busy={loading} error={error} onCancel={()=>setReview(null)} onConfirm={submit}/>}
    <div className="flex items-center gap-2">
      {!archived && <Link className="rounded-lg border border-border p-2 hover:text-primary"
        href={"/inventory/"+inventoryId+"/edit"} title="재고 수정" aria-label="재고 수정"><Pencil size={16}/></Link>}
      <button type="button" className="rounded-lg border border-border p-2 font-semibold text-primary disabled:text-muted"
        disabled={loading || refreshing || (!archived && !!blocked)} onClick={()=>open(archived?"restore":"archive")}>
        {archived?"복원":"보관"}
      </button>
      <button type="button" className="rounded-lg border border-border p-2 text-danger disabled:opacity-40"
        title={reason || "재고 삭제"} aria-label="재고 삭제" disabled={!!reason || loading || refreshing}
        onClick={()=>open("delete")}><Trash2 size={16}/></button>
    </div>
    <p className="mt-1 whitespace-normal text-xs text-muted">{reason || "삭제 가능"}</p>
    {flags?.history && <Link className="text-xs text-primary" href={"/transactions?part="+partId}>거래 이력 보기</Link>}
  </div>;
}
