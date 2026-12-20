import { supabase } from "@/lib/supabase";

export default async function Home() {
  const { data, error } = await supabase
    .from("companies")
    .select("*")
    .limit(1);

  return (
    <main className="p-10">
      <h1 className="text-2xl font-bold">
        StockConnect
      </h1>

      {error ? (
        <p className="mt-4 text-red-500">
          연결 오류: {error.message}
        </p>
      ) : (
        <p className="mt-4 text-green-600">
          Supabase 연결 성공!
        </p>
      )}
    </main>
  );
}