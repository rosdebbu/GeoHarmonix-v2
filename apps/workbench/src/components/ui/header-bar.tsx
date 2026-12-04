const HEADER_STYLE = { background: 'var(--glass)' };

export function HeaderBar({ children }: { children: React.ReactNode }) {
  return (
    <header
      className="border-line tablet:px-4 sticky top-0 z-40 flex h-14 items-center gap-2 border-b px-3 backdrop-blur-md xl:h-13 xl:px-5"
      style={HEADER_STYLE}
    >
      {children}
    </header>
  );
}
