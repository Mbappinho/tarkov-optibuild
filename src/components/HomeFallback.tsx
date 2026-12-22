export function HomeFallback() {
  return (
    <div className="flex min-h-full flex-1 flex-col" aria-busy="true">
      <div className="h-12 border-b border-border bg-canvas" />
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="border-b border-border bg-surface p-4 lg:border-r lg:border-b-0">
          <div className="animate-skeleton motion-reduce:animate-none h-9 rounded-md bg-surface-raised" />
          <div className="animate-skeleton motion-reduce:animate-none mt-4 h-56 rounded-md bg-surface-raised" />
          <div className="animate-skeleton motion-reduce:animate-none mt-5 h-72 rounded-md bg-surface-raised" />
        </div>
        <div className="flex flex-col gap-5 p-4 sm:p-6">
          <div className="animate-skeleton motion-reduce:animate-none h-10 w-64 rounded-md bg-surface" />
          <div className="animate-skeleton motion-reduce:animate-none h-24 rounded-md bg-surface" />
          <div className="animate-skeleton motion-reduce:animate-none h-64 rounded-md bg-surface" />
        </div>
      </div>
    </div>
  );
}
