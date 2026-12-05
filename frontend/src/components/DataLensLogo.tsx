export function DataLensLogo({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="128" height="128" rx="28" fill="#111A2E" />
      <rect x="6" y="6" width="116" height="116" rx="24" stroke="#26344D" strokeWidth="4" />
      <rect
        x="24"
        y="24"
        width="80"
        height="80"
        rx="16"
        stroke="#22D3EE"
        strokeOpacity="0.7"
        strokeWidth="4"
      />
      <rect x="37" y="64" width="13" height="26" rx="4" fill="#3B82F6" />
      <rect x="57.5" y="44" width="13" height="46" rx="4" fill="#22D3EE" />
      <rect x="78" y="54" width="13" height="36" rx="4" fill="#8B5CF6" />
    </svg>
  );
}
