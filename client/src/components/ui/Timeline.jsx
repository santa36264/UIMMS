import Badge from './Badge';

export default function Timeline({ items }) {
  if (!items || items.length === 0) {
    return <p className="text-sm text-slate-400">No history yet.</p>;
  }
  return (
    <ol className="relative ml-3 border-l border-slate-200">
      {items.map((item, i) => (
        <li key={i} className="mb-4 ml-4">
          <span
            className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 ${
              item.active ? 'border-indigo-500 bg-white' : 'border-slate-300 bg-white'
            }`}
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-slate-800">{item.title}</p>
            {item.status && <Badge tone={item.tone || 'slate'}>{item.status}</Badge>}
          </div>
          {item.meta && <p className="text-xs text-slate-500">{item.meta}</p>}
        </li>
      ))}
    </ol>
  );
}