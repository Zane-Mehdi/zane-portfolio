export function Arrow({ size, down }: { size: number; down?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 20V5M5 11.5 12 4.5l7 7"
        transform={down ? 'rotate(180 12 12)' : undefined}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
