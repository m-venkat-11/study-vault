export function BrandLogo({
  compact = false,
  size = 'md',
}: {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconSize = size === 'lg' ? 'h-10 w-10' : size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} flex shrink-0 items-center justify-center rounded-xl shadow-lg`}
        style={{ background: 'var(--sv-accent-pill)' }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" className="h-[70%] w-[70%]" fill="none">
          <path d="M16 5L3 11L16 17L29 11L16 5Z" fill="#E0E7FF" />
          <path
            d="M8 14V20.5C8 23.2 11.6 25.5 16 25.5C20.4 25.5 24 23.2 24 20.5V14L16 17.8L8 14Z"
            fill="#C7D2FE"
            fillOpacity="0.92"
          />
          <path d="M27 12V20" stroke="#DDD6FE" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="27" cy="21.5" r="1.6" fill="#38BDF8" />
        </svg>
      </div>
      {!compact && (
        <span className={`${textSize} font-bold tracking-tight`}>
          <span className="text-[var(--sv-text-primary)]">Study</span>
          <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-purple-400 bg-clip-text text-transparent">
            Vault
          </span>
        </span>
      )}
    </div>
  );
}
