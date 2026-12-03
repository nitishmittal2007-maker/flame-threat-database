export default function FlameLogo({ size = 40 }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-flame-400 to-flame-600 shadow-[0_0_24px_rgba(255,122,13,.55)]"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 64 64" width={size * 0.62} height={size * 0.62}>
        <path d="M32 6c3 11 17 17 17 33a17 17 0 0 1-34 0c0-9 6-13 9-19 1 4 4 6 5 6-1-8 0-14 3-20z" fill="#120f0c" />
      </svg>
    </div>
  );
}
