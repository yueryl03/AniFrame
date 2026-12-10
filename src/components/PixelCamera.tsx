export function PixelCamera({ className = '', detail = false }: { className?: string; detail?: boolean }) {
  return <svg viewBox="0 0 32 26" fill="none" className={className} aria-hidden="true" shapeRendering="crispEdges">
    <path fill="currentColor" fillRule="evenodd" d="M2 6h6V4h3V1h10v3h3v2h5v2h2v15h-2v2H3v-2H1V8h1zm3 3v12h22V9h-6V6h-9v3z" />
    <path fill="currentColor" fillRule="evenodd" d="M13 9h6v2h3v7h-3v2h-6v-2h-3v-7h3zm1 4v4h4v-4z" />
    <path fill="currentColor" d="M23 10h3v2h-3z" />
    {detail && <path fill="#efdbff" d="M14 12h3v2h-3z" />}
  </svg>
}
