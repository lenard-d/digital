/**
 * Small line icons drawn in a 16×16 box. They are SVG, so they sit exactly in the
 * middle of their button; text glyphs like × sit on the font baseline instead.
 */
export function CloseIcon({ size = 10 }: { size?: number }): React.JSX.Element {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      <path d="M3.5 3.5 L12.5 12.5 M12.5 3.5 L3.5 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </svg>
  )
}

export function PlusIcon({ size = 12 }: { size?: number }): React.JSX.Element {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      <path d="M8 2.5 V13.5 M2.5 8 H13.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  )
}

export function ChevronIcon({ open, size = 10 }: { open: boolean; size?: number }): React.JSX.Element {
  return (
    <svg className="icon chevron-icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden style={{ transform: open ? 'rotate(90deg)' : undefined }}>
      <path d="M6 3.5 L10.5 8 L6 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  )
}
