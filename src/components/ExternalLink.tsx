/**
 * A link to an external retailer page. Opens in a SEPARATE browser tab and
 * never replaces the app (so the user can go back to us with one tab switch).
 *
 * This is a plain anchor with target="_blank" — the correct, reliable behaviour
 * in real browsers and in a published web/mobile app. (We deliberately do NOT
 * intercept the click with window.open/location, which can hijack the current
 * tab when popups are blocked.)
 */
export function ExternalLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {children}
    </a>
  );
}
