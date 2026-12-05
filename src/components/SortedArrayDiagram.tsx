import { SORTED_ARRAY_PREVIEW } from '../data/learningContent';

export function SortedArrayDiagram() {
  return (
    <figure
      aria-label="Conceptual diagram of a sorted array with low, mid, and high boundaries"
      className="rounded-lg border border-[#ECEEF2] bg-[#F8F9FB] px-4 py-5 sm:px-6 sm:py-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-mono text-[#6B7280]">
        <span>Sorted array</span>
        <span className="tabular-nums">indices 0–6</span>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {SORTED_ARRAY_PREVIEW.map((cell) => {
          const isMid = cell.pointer === 'mid';
          const isBoundary = cell.pointer === 'low' || cell.pointer === 'high';

          return (
            <div key={cell.index} className="flex flex-col items-center">
              <div
                className={`flex h-11 w-full items-center justify-center rounded-md border font-mono text-[13px] tabular-nums sm:h-12 sm:text-[15px] ${
                  isMid
                    ? 'border-[#465685] bg-[#EEF1F7] font-medium text-[#37456E]'
                    : isBoundary
                      ? 'border-[#D1D5DB] bg-[#FFFFFF] font-medium text-[#111827]'
                      : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#4B5563]'
                }`}
              >
                {cell.value}
              </div>

              <span className="mt-1.5 font-mono text-[11px] tabular-nums text-[#6B7280]">
                {cell.index}
              </span>

              <div className="mt-1 h-4 flex items-center justify-center">
                {cell.pointer ? (
                  <span
                    className={`font-mono text-[11px] leading-none ${
                      isMid
                        ? 'font-medium text-[#465685]'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    {cell.pointer}
                  </span>
                ) : (
                  <span className="sr-only">element</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div
        aria-hidden="true"
        className="mt-3 flex items-center gap-2 pt-2 border-t border-[#ECEEF2]"
      >
        <div className="flex flex-1 items-center gap-2">
          <span className="h-[1px] flex-1 bg-[#D1D5DB]" />
          <span className="font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
            active search range
          </span>
          <span className="h-[1px] flex-1 bg-[#D1D5DB]" />
        </div>
      </div>

      <figcaption className="sr-only">
        A sorted array of seven ascending integers—4, 11, 18, 25, 33, 42, and
        57—with low at index 0, mid at index 3, and high at index 6.
      </figcaption>
    </figure>
  );
}
