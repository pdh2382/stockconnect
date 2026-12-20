"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const regions = [
  "서울", "부산", "대구", "인천",
  "광주", "대전", "울산", "세종",
  "경기", "강원", "충북", "충남",
  "전북", "전남", "경북", "경남", "제주",
];

const fields = [
  {
    name: "name",
    label: "기업명",
    placeholder: "예: 한국정밀기계",
    required: true,
  },
  {
    name: "business_number",
    label: "사업자등록번호",
    placeholder: "000-00-00000",
    required: true,
  },
  {
    name: "industry",
    label: "업종",
    placeholder: "예: 산업용 기계 제조업",
    required: false,
  },
  {
    name: "address",
    label: "상세 주소",
    placeholder: "기업의 상세 주소",
    required: false,
  },
  {
    name: "phone",
    label: "대표 연락처",
    placeholder: "055-000-0000",
    required: false,
  },
] as const;

export default function CompanyRegistrationForm() {
  const router = useRouter();
  const supabase = createClient();

  const [form, setForm] = useState({
    name: "",
    business_number: "",
    industry: "",
    region: "",
    address: "",
    phone: "",
    description: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function updateField(
    name: keyof typeof form,
    value: string
  ) {
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    setError("");

    const businessNumber = form.business_number
      .trim()
      .replace(/-/g, "");

    if (!form.name.trim()) {
      setError("기업명을 입력해 주세요.");
      return;
    }

    if (!/^\d{10}$/.test(businessNumber)) {
      setError("사업자등록번호는 숫자 10자리여야 합니다.");
      return;
    }

    if (!form.region) {
      setError("소재 지역을 선택해 주세요.");
      return;
    }

    setLoading(true);

    try {
      const { error: registerError } =
        await supabase.rpc("register_company", {
          p_name: form.name.trim(),
          p_business_number: businessNumber,
          p_region: form.region,
          p_industry: form.industry.trim() || null,
          p_address: form.address.trim() || null,
          p_phone: form.phone.trim() || null,
          p_description: form.description.trim() || null,
        });

      if (registerError) {
        if (registerError.code === "23505") {
          setError("이미 등록된 사업자등록번호입니다.");
        } else if (registerError.code === "P0001") {
          setError(registerError.message);
        } else {
          setError("기업 등록 중 오류가 발생했습니다.");
          console.error(registerError);
        }
        return;
      }

      router.replace("/onboarding");
      router.refresh();

    } catch {
      setError("기업 등록 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-border bg-white px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-blue-100";

  return (
    <section className="flex justify-center px-6 py-16">

      <div className="w-full max-w-xl rounded-2xl border border-border bg-surface p-8 shadow-sm">

        <div className="mb-8 text-center">
          <div className="mb-4 inline-flex rounded-xl bg-blue-50 p-4 text-primary">
            <Building2 size={32} />
          </div>

          <h1 className="text-2xl font-bold">
            기업 정보 등록
          </h1>

          <p className="mt-3 text-sm text-muted">
            StockConnect에서 활동할 기업을 등록하세요.
          </p>
        </div>

        <div className="mb-8 flex items-center justify-center gap-3 border-b border-border pb-6 text-xs">
          <span className="font-medium text-success">
            ✓ 계정 생성
          </span>
          <span className="text-muted">→</span>
          <span className="font-semibold text-primary">
            ② 기업 정보 등록
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          {fields.map((field) => (
            <div key={field.name}>
              <label
                htmlFor={field.name}
                className="mb-2 block text-sm font-medium"
              >
                {field.label}
                {field.required && (
                  <span className="ml-1 text-danger">*</span>
                )}
              </label>

              <input
                id={field.name}
                type={field.name === "phone" ? "tel" : "text"}
                value={form[field.name]}
                onChange={(e) =>
                  updateField(field.name, e.target.value)
                }
                placeholder={field.placeholder}
                required={field.required}
                className={inputClass}
              />
            </div>
          ))}

          {/* 소재 지역 */}
          <div>
            <label
              htmlFor="region"
              className="mb-2 block text-sm font-medium"
            >
              소재 지역
              <span className="ml-1 text-danger">*</span>
            </label>

            <select
              id="region"
              value={form.region}
              onChange={(e) =>
                updateField("region", e.target.value)
              }
              required
              className={inputClass}
            >
              <option value="">지역을 선택하세요</option>

              {regions.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>
          </div>

          {/* 기업 소개 */}
          <div>
            <label
              htmlFor="description"
              className="mb-2 block text-sm font-medium"
            >
              기업 소개
            </label>

            <textarea
              id="description"
              value={form.description}
              onChange={(e) =>
                updateField("description", e.target.value)
              }
              placeholder="주요 사업 및 생산 품목을 소개해 주세요."
              rows={4}
              className={inputClass}
            />
          </div>

          <div className="rounded-lg bg-slate-100 p-4 text-xs leading-relaxed text-muted">
            기업 최초 등록자는 해당 기업의 관리자(owner)로 지정됩니다.
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-danger"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-primary py-3 font-medium text-white transition hover:bg-primary-hover disabled:opacity-50"
          >
            {loading ? "기업 등록 중..." : "기업 등록 완료"}
          </button>

        </form>
      </div>
    </section>
  );
}