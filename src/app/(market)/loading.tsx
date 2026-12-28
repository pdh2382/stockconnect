export default function Loading() {
  return (
    <p role="status" className="p-12 text-center text-muted">
      <span aria-hidden className="mr-2 inline-block size-4 rounded-full border-2 border-primary border-t-transparent motion-safe:animate-spin" />최신 정보를 불러오고 있습니다…
    </p>
  );
}
