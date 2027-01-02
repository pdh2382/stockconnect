import "./market.css";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <section className="market">
      {children}
    </section>
  );
}
