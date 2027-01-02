"use client";
import RegionPicker from "./RegionPicker";
import type { Part } from "./InventoryDetailsForm";
import PartPicker from "./PartPicker";
import { describeSpecs } from "@/lib/specs";
import { notifySuccess } from "./ActionNotice";
import ConfirmDialog from "./ConfirmDialog";
import {
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Listing, Need } from "@/lib/market";
import { total, won } from "@/lib/pricing";
import type { supplyOptions } from "@/lib/supply";

export function Submit({
  action,
  fields = {},
  label,
  children,
  secondary = false,
  confirmation,
  summary,
}: {
  action: string;
  fields?: Record<string, string | number>;
  label: string;
  children?: ReactNode;
  secondary?: boolean;
  confirmation?: string;
  summary?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const sending = useRef(false);
  const [review, setReview] = useState<{details: string; run: () => void} | null>(null);
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (review || sending.current || pending) return;
    const form = e.currentTarget;
    const payload = { ...fields, ...Object.fromEntries(new FormData(form)) };
    const run = () => execute(form, payload);
    if (action === "request" || action === "order") return run();
    setError("");
    const offer = action === "offer"
      ? [payload.qty + "개 · 단가 " + won(Number(payload.price)),
         "공급일 " + payload.delivery + (payload.ends ? " ~ " + payload.ends : "")].join("\n")
      : "";
    setReview({ details: [summary, offer, confirmation].filter(Boolean).join("\n"), run });
  }
  function execute(form: HTMLFormElement, payload: Record<string, FormDataEntryValue | number>) {
    if (sending.current || pending) return;
    sending.current = true;
    setError("");
    start(async () => {
      try {
        const { error } = await createClient().rpc("market", {
          action,
          payload,
        });
        if (error) {
          setError(
            error.code === "P0001"
              ? error.message
              : error.code === "23505"
                ? "이미 등록한 항목입니다."
                : "처리할 수 없습니다. 입력값과 현재 상태를 확인해 주세요.",
          );
          return;
        }
        setReview(null);
        notifySuccess(label + " 처리가 완료되었습니다.");
        form.reset();
        form.closest("details")?.removeAttribute("open");
        if (action === "order" || action === "accept")
          router.push("/transactions");
        if (action === "request") router.replace("/requests?view=mine");
        if (action === "offer") router.replace("/requests");
        router.refresh();
      } catch {
        setError(
          "처리 결과를 확인할 수 없습니다. 다시 보내기 전에 목록을 확인하세요.",
        );
      } finally {
        sending.current = false;
      }
    });
  }
  return (
    <>
      {review && (
        <ConfirmDialog
          title={(action === "decline" ? "공급 제안을 거절" : action === "accept" ? "공급 제안을 수락" : label) + "하시겠습니까?"}
          details={review.details}
          danger={["reject", "cancel", "decline"].includes(action)}
          busy={pending}
          error={error}
          onCancel={() => { setReview(null); setError(""); }}
          onConfirm={review.run}
        />
      )}
      <form onSubmit={send} className={children ? "fields" : ""}>
        {children}
        {error && !review && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <button
          className={secondary ? "outlineBtn" : "blueBtn"}
          disabled={pending}
        >
          {pending ? "처리 중…" : label}
        </button>
      </form>
    </>
  );
}
function Note({ title = "요청 메시지" }: { title?: string }) {
  return (
    <label className="wide">
      {title}
      <textarea required name="note" maxLength={1500} rows={3} />
    </label>
  );
}
function Quantity({
  max,
  onChange,
}: {
  max: number;
  onChange?: (n: number) => void;
}) {
  return (
    <label>
      수량 (개)
      <input
        required
        type="number"
        name="qty"
        min={1}
        max={max}
        defaultValue={1}
        onChange={(e) => onChange?.(+e.target.value)}
      />
    </label>
  );
}
function Day({
  name,
  label,
  min,
  max,
  onChange,
}: {
  name: string;
  label: string;
  min?: string;
  max?: string;
  onChange?: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <input
        required
        type="date"
        name={name}
        min={min}
        max={max}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </label>
  );
}
export function Order({ item, today }: { item: Listing; today: string }) {
  const [mode, setMode] = useState(item.sale ? "buy" : "rent"),
    [qty, setQty] = useState(1),
    [a, setA] = useState(""),
    [b, setB] = useState("");
  const price = (mode === "buy" ? item.sale : item.rent) ?? 0;
  return (
    <Submit
      action="order"
      label={mode === "buy" ? "구매 요청 보내기" : "대여 요청 보내기"}
      fields={{ stock: item.id, kind: mode, price }}
    >
      <label>
        거래 방식
        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setA("");
            setB("");
          }}
        >
          {item.sale !== null && <option value="buy">구매</option>}
          {item.rent !== null && <option value="rent">대여</option>}
        </select>
      </label>
      <Quantity max={item.qty} onChange={setQty} />
      {mode === "rent" && (
        <>
          <Day min={today} label="시작일" name="starts" onChange={setA} />
          <Day
            label="종료일 (포함)"
            name="ends"
            min={a || today}
            onChange={setB}
          />
        </>
      )}
      <Note />
      <div className="wide rounded-lg bg-blue-50 p-4">
        개당 {mode === "rent" ? "하루 " : ""}
        {won(price)} · 예상 총액{" "}
        <strong>
          {mode === "rent" && (!a || !b)
            ? "기간을 선택하세요"
            : total(price, qty, a, b)}
        </strong>
        <p>공급 기업 승인 시 재고가 반영됩니다. 결제는 진행되지 않습니다.</p>
      </div>
    </Submit>
  );
}
export function RequestForm({
  today,
  q,
  region,
  kind,
}: {
  today: string;
  q: string;
  region: string;
  kind: string;
}) {
  const [part,choose] = useState<Part | null>(null);
  const [picking,pick] = useState(false);
  const isCode = /^[a-z0-9._/-]*\d[a-z0-9._/-]*$/i.test(q);
  const draft: Record<string, string> = {
    title: q ? (q + " 긴급 조달").slice(0, 150) : "",
    part: isCode ? "" : q,
    code: isCode ? q : "",
    region,
  };
  return (
    <>
    <div className="my-4">
      <button type="button" className="outlineBtn" onClick={()=>pick(!picking)}>{picking ? "검색 닫기" : "공통 부품 선택"}</button>
      {part && <button type="button" className="outlineBtn ml-2" onClick={()=>{choose(null);pick(false);}}>직접 입력</button>}
      {picking && <PartPicker select={p=>{choose(p);pick(false);}} />}
    </div>
    <Submit action="request" label="긴급 요청 등록" fields={part ? {part_id:part.id} : {}}>
      {q && (
        <p className="wide">
          검색 조건을 옮겼습니다. 부품명과 품번을 확인하세요.
        </p>
      )}
      {Object.entries({
        title: "요청 제목",
        part: "부품명",
        code: "부품번호",
        maker: "제조사",

      }).map(([name, label]) => (
        <label key={name} className={name === "title" ? "wide" : ""}>
          {label}
          <input
            key={name==="title" ? name : part?.id ?? "manual"}
            readOnly={!!part && ["part","code","maker"].includes(name)}
            defaultValue={part && name==="part" ? part.name : part && name==="code" ? part.part_number :
              part && name==="maker" ? part.manufacturer : draft[name] ?? ""}
            required
            maxLength={150}
            name={name}
          />
        </label>
      ))}
      <RegionPicker key={region} initial={region} />
      {part ? <p className="wide">공통 규격 · {describeSpecs(part.specifications) || "등록된 규격 없음"}</p> :
        <label className="wide">요청 규격 (선택) · 카탈로그에 추가되지 않습니다
          <textarea name="requested_specs" maxLength={1500} rows={2} />
        </label>}
      <Quantity max={2147483647} />
      <label>
        희망 방식
        <select name="kind" defaultValue={kind === "rent" ? "rent" : "buy"}>
          <option value="buy">구매</option>
          <option value="rent">대여</option>
        </select>
      </label>
      <Day min={today} label="필요 기한" name="deadline" />
      <Note title="상세 요청 내용 · 소속 기업이 있는 회원에게 공개됩니다" />
    </Submit>
    </>
  );
}
export function Proposal({
  today,
  need,
  options,
}: {
  today: string;
  need: Need;
  options: ReturnType<typeof supplyOptions>;
}) {
  const [id, select] = useState("");
  const [delivery, setDelivery] = useState("");
  const stock = options.find((s) => s.id === id);
  if (!options.length)
    return (
      <a href="/inventory/new">추가로 제안할 재고가 없습니다. 재고 등록 →</a>
    );
  return (
    <Submit action="offer" fields={{ id: need.id }} label="공급 제안 등록"
      summary={[need.company, need.title, stock?.label].join(" · ")}
      confirmation="상대가 수락하면 거래가 승인되고 재고가 차감됩니다.">
      <label className="wide">
        공급할 자사 재고
        <select
          required
          name="stock"
          value={id}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">부품 선택</option>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.exact ? "[공통 부품 일치] " : s.matches ? "[품번 후보] " : "[대체 검토] "}
              {s.label} · {s.qty}개
            </option>
          ))}
        </select>
      </label>
      {stock && (
        <p className="wide">
          {stock.exact ? "공통 부품 일치" : stock.matches && stock.sameMaker
            ? "품번·제조사 일치 · 규격 확인 필요"
            : "품번 또는 제조사가 다릅니다. 대체 사유를 메시지에 적어 주세요."}{" "}
          등록 단가는 변경할 수 있습니다.
        </p>
      )}
      <Quantity key={id} max={Math.min(need.qty, stock?.qty ?? need.qty)} />
      <label>
        {need.kind === "buy" ? "판매" : "일일 대여"} 단가 (원)
        <input
          key={id}
          defaultValue={stock?.price ?? ""}
          required
          name="price"
          type="number"
          min={1}
          max={2147483647}
        />
      </label>
      <Day
        min={today}
        name="delivery"
        onChange={setDelivery}
        label="공급 가능일"
        max={need.deadline}
      />
      {need.kind === "rent" && (
        <Day name="ends" min={delivery || today} label="대여 종료일" />
      )}
      <Note title="제안 메시지" />
      <p className="wide">상대가 수락하면 즉시 승인되고 재고가 차감됩니다.</p>
    </Submit>
  );
}
