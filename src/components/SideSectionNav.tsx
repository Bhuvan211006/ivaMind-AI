import { HOMEPAGE_SIDE_DOT_SECTIONS, type PrimaryNavKey } from './homepageData';

interface SideSectionNavProps {
  activeSectionId: string;
  onSelectSection: (sectionId: string, navKey: PrimaryNavKey) => void;
}

export function SideSectionNav({
  activeSectionId,
  onSelectSection,
}: SideSectionNavProps) {
  return (
    <nav
      aria-label="Homepage section progress indicator"
      className="fixed right-3 2xl:right-5 top-1/2 -translate-y-1/2 z-30 hidden xl:flex flex-col items-end gap-2.5"
    >
      {HOMEPAGE_SIDE_DOT_SECTIONS.map((section) => {
        const isActive = activeSectionId === section.id;
        return (
          <div key={section.id} className="relative flex items-center group">
            <span
              className={`pointer-events-none mr-2.5 whitespace-nowrap rounded-md border border-slate-700/80 bg-[#0A1022]/95 px-2.5 py-1 text-[11px] font-medium shadow-lg transition-all duration-150 ${
                isActive
                  ? 'text-cyan-300 opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0'
                  : 'text-slate-200 opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0'
              }`}
            >
              {section.label}
            </span>

            <button
              type="button"
              aria-label={`Scroll to ${section.label}`}
              aria-current={isActive ? 'location' : undefined}
              onClick={() => onSelectSection(section.id, section.navKey)}
              className="p-1.5 flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <span
                aria-hidden="true"
                className={`block rounded-full transition-all duration-200 ${
                  isActive
                    ? 'h-3 w-3 bg-gradient-to-tr from-violet-400 to-cyan-400 ring-4 ring-cyan-400/20 shadow-[0_0_12px_rgba(34,211,238,0.6)]'
                    : 'h-2 w-2 bg-slate-600 group-hover:bg-cyan-300 group-hover:scale-125'
                }`}
              />
            </button>
          </div>
        );
      })}
    </nav>
  );
}
