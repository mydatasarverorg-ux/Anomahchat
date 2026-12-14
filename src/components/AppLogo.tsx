export function AppLogo({
  className = 'w-9 h-9',
}: {
  className?: string;
}) {
  return (
    <img
      src="./anomah-logo.png"
      alt="Anomah Chat Logo"
      draggable={false}
      className={`object-contain select-none ${className}`}
    />
  );
}
