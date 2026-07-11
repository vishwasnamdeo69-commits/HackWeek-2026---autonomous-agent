export function AmbientBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-void">
      <div className="absolute inset-0 bg-grid-fade" />
      <div
        className="absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full opacity-30 blur-[120px] animate-float-slow"
        style={{ background: "radial-gradient(circle, #6366F1, transparent 70%)" }}
      />
      <div
        className="absolute top-1/3 right-0 h-[480px] w-[480px] rounded-full opacity-20 blur-[130px] animate-float-slow"
        style={{ background: "radial-gradient(circle, #22D3EE, transparent 70%)", animationDelay: "1.5s" }}
      />
      <div
        className="absolute bottom-0 left-1/3 h-[420px] w-[420px] rounded-full opacity-20 blur-[130px] animate-float-slow"
        style={{ background: "radial-gradient(circle, #A855F7, transparent 70%)", animationDelay: "3s" }}
      />
      <svg className="absolute inset-0 h-full w-full opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="grid" width="42" height="42" patternUnits="userSpaceOnUse">
            <path d="M 42 0 L 0 0 0 42" fill="none" stroke="white" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
      </svg>
    </div>
  );
}
