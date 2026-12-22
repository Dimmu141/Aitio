import { Poster } from "@/components/Poster";
import { starText } from "@/components/Stars";
import type { DiaryEntryView } from "@/lib/diary/service";

/**
 * A year as small posters with their stars. A picture of the list below it, so it is hidden
 * from screen readers and the keyboard; a tap goes to the entry.
 */
export function DiaryWall({ entries }: { entries: DiaryEntryView[] }) {
  return (
    <div aria-hidden="true" className="ai-minis">
      {entries.map((entry) => (
        <a key={entry.id} href={`#entry-${entry.id}`} tabIndex={-1}>
          <Poster slug={entry.production.slug} title={entry.production.title} />
          <span className="ai-minis__stars">{starText(entry.rating ?? 0)}</span>
        </a>
      ))}
    </div>
  );
}
