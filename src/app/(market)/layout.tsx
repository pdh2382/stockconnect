import "./market.css";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <section className="market">
      {children}
      <p className="mt-8">
        [시연] 표시는 가상 기업과 예시 데이터입니다. 실제 거래와 결제는 진행되지
        않습니다.
      </p>
    </section>
  );
}
