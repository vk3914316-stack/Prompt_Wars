interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'h-6 w-6' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.75"
        y="2.75"
        width="18.5"
        height="18.5"
        rx="4.25"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <line
        x1="12"
        y1="6.5"
        x2="12"
        y2="17.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.25" fill="#465685" />
    </svg>
  );
}
