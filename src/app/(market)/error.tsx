"use client";
export default function ErrorPage() {
  return (
    <div className="panel" role="alert">
      정보를 불러오지 못했습니다. 로그인 상태를 확인해 주세요.{" "}
      <button className="outlineBtn" onClick={() => location.reload()}>
        다시 시도
      </button>
    </div>
  );
}
