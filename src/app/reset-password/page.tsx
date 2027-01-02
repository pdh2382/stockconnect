import ResetForm from "./ResetForm";
export default async function ResetPage({searchParams}:{searchParams:Promise<{expired?:string}>}) {
  return <ResetForm expired={(await searchParams).expired==="1"} />;
}
