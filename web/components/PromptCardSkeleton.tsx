export default function PromptCardSkeleton() {
  return (
    <div className="flex flex-col animate-pulse">
      <div className="aspect-[4/3] w-full rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]" />
      <div className="mt-3 h-4 w-3/4 rounded bg-[#F4F4F5]" />
      <div className="mt-2 h-3 w-1/2 rounded bg-zinc-100" />
    </div>
  );
}
