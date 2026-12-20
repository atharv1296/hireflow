export default function SectionHeading({ eyebrow, title, subtitle, align = 'center', light = false }) {
  const aligned = align === 'center' ? 'text-center mx-auto max-w-2xl' : 'max-w-2xl';
  return (
    <div className={aligned}>
      {eyebrow && (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide ${
            light
              ? 'bg-blue-500/20 text-blue-200 border border-blue-400/30'
              : 'bg-blue-50 text-blue-700 border border-blue-100'
          }`}
        >
          {eyebrow}
        </span>
      )}
      <h2
        className={`mt-3 text-2xl font-bold tracking-tight sm:text-3xl ${
          light ? 'text-white' : 'text-slate-900'
        }`}
      >
        {title}
      </h2>
      {subtitle && (
        <p className={`mt-2.5 text-sm sm:text-base leading-relaxed ${light ? 'text-slate-300' : 'text-slate-600'}`}>
          {subtitle}
        </p>
      )}
    </div>
  );
}
