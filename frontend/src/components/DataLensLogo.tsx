export function DataLensLogo({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="128" height="128" rx="28" fill="#3730a3" />
      <rect
        x="22"
        y="22"
        width="84"
        height="84"
        rx="16"
        stroke="#ffffff"
        strokeOpacity="0.9"
        strokeWidth="5"
      />
      <rect x="36" y="64" width="13" height="28" rx="4" fill="#ffffff" />
      <rect x="57" y="46" width="13" height="46" rx="4" fill="#2dd4bf" />
      <rect x="78" y="56" width="13" height="36" rx="4" fill="#ffffff" />
    </svg>
  );
}
