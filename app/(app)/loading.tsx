export default function Loading() {
  return (
    <div className="app-content" aria-busy="true" aria-label="Loading">
      <div className="shimmer h-3 w-24 rounded-[4px]" />
      <div className="mt-3 shimmer h-8 w-72 max-w-full rounded-[4px]" />
      <div className="mt-3 shimmer h-4 w-[28rem] max-w-full rounded-[4px]" />
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="shimmer h-[92px] rounded-[6px]" />
        ))}
      </div>
      <div className="panel mt-6 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex gap-4 border-b border-line px-5 py-4 last:border-0">
            <div className="flex-1 space-y-2">
              <div className="shimmer h-3 w-20 rounded-[4px]" />
              <div className="shimmer h-4 w-3/4 rounded-[4px]" />
            </div>
            <div className="shimmer hidden h-6 w-24 rounded-[4px] sm:block" />
          </div>
        ))}
      </div>
    </div>
  )
}
