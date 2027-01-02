"use client";
import { MAX_PG_INTEGER } from "@/lib/inventory/validation";

type Props = {
  total:string;
  available:string;
  setTotal:(value:string)=>void;
  setAvailable:(value:string)=>void;
  className:string;
};

export default function QuantityFields({total,available,setTotal,setAvailable,className}:Props) {
  const validTotal=/^\d+$/.test(total) && Number(total)<=MAX_PG_INTEGER;
  const max=validTotal ? Number(total) : 0;
  const invalid=!validTotal || !/^\d+$/.test(available) || Number(available)>max;
  return <>
    {(["quantity","available_quantity"] as const).map((name,i)=>
      <label key={name} className="space-y-2 text-sm font-medium">
        <span>{i ? "거래 가능 수량" : "전체 보유 수량"} (개) *</span>
        <input type="number" name={name} inputMode="numeric" min={0} step={1}
          max={i ? max : MAX_PG_INTEGER} className={className} required
          value={i ? available : total} aria-describedby="quantity-limit"
          onChange={e=>{
            const field=e.currentTarget;
            field.setCustomValidity(/^\d+$/.test(field.value) ? "" : "0 이상의 정수만 입력하세요.");
            (i ? setAvailable : setTotal)(field.value);
          }}/>
      </label>
    )}
    <p id="quantity-limit" aria-live="polite" className={"col-span-full text-sm "+(invalid ? "text-danger" : "text-muted")}>
      {invalid && "수량을 확인하세요. "}전체 보유 수량은 0 이상의 정수, 거래 가능 수량은 0~{max.toLocaleString("ko-KR")}개 사이의 정수로 입력하세요.
    </p>
  </>;
}
