export default function PromptCardSkeleton() {
  return (
    <div className="flex flex-col animate-pulse">
      <div className="aspect-[4/3] w-full rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]" />
      <div className="mt-3 h-4 w-3/4 rounded bg-[#F4F4F5]" />
      <div className="mt-2 flex items-center gap-1.5">
        <div className="h-5 w-16 rounded-md bg-[#F4F4F5]" />
        <div className="h-5 w-10 rounded-md bg-[#F4F4F5]" />
        <div className="h-5 w-10 rounded-md bg-[#F4F4F5]" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <div className="h-8 w-28 rounded-lg bg-[#F4F4F5]" />
        <div className="h-4 w-14 rounded bg-[#F4F4F5]" />
      </div>
    </div>
  );
}
