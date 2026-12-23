export function Arrow({ size, turn = 0 }: { size: number; turn?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 20V5M5 11.5 12 4.5l7 7"
        transform={`rotate(${turn} 12 12)`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
