import { useMemo, useState } from 'react';
import domains from '../../config/daggerheart/domains.json';
import { FormattedText } from '../ui/FormattedText';

export interface PickableDomainCard {
  id: string;
  domain: string;
  level: number;
  name: string;
  description: string;
  type?: string;
  recallCost?: number;
}

interface DomainCardPickerProps {
  cards: PickableDomainCard[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  /** Card ids that can't be picked right now (e.g. already chosen elsewhere). */
  disabledIds?: string[];
  emptyText?: string;
  /** Visual theme: parchment sheet (default) or the dark level-up dialog. */
  tone?: 'light' | 'dark';
}

const domainName = (id: string) => domains.find((d) => d.id === id)?.name ?? id;

/**
 * Lets players read every candidate domain card in full before choosing.
 * Cards show a short preview; "Read card" expands the whole text in place.
 */
export function DomainCardPicker({
  cards,
  selectedIds,
  onToggle,
  disabledIds = [],
  emptyText = 'No domain cards available.',
  tone = 'light',
}: DomainCardPickerProps) {
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const domainIds = useMemo(
    () => Array.from(new Set(cards.map((c) => c.domain))),
    [cards],
  );

  const visible = useMemo(
    () =>
      cards
        .filter((c) => domainFilter === 'all' || c.domain === domainFilter)
        .slice()
        .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)),
    [cards, domainFilter],
  );

  const toggleExpanded = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const dark = tone === 'dark';
  const styles = dark
    ? {
        card: 'border-slate-600 bg-slate-800/40 hover:border-slate-400',
        selected: 'border-amber-500 bg-amber-950/40',
        meta: 'text-slate-400',
        name: 'text-slate-100',
        body: 'text-slate-300',
        chip: 'border-slate-600 text-slate-300 hover:border-slate-400',
        chipActive: 'border-amber-500 bg-amber-900/40 text-amber-100',
        link: 'text-amber-300 hover:text-amber-200',
      }
    : {
        card: 'border-ink/20 hover:border-ink/40',
        selected: 'border-oxblood bg-oxblood/8',
        meta: 'text-ink-faint',
        name: 'text-ink',
        body: 'text-ink-muted',
        chip: 'border-ink/20 text-ink-muted hover:border-ink/40',
        chipActive: 'border-oxblood bg-oxblood/10 text-oxblood',
        link: 'text-oxblood hover:underline',
      };

  if (cards.length === 0) {
    return <p className={`text-sm ${styles.meta}`}>{emptyText}</p>;
  }

  return (
    <div className="space-y-3">
      {domainIds.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {['all', ...domainIds].map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setDomainFilter(id)}
              className={`border px-2 py-0.5 font-display text-xs tracking-wide transition-colors ${
                domainFilter === id ? styles.chipActive : styles.chip
              }`}
            >
              {id === 'all' ? 'All domains' : domainName(id)}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {visible.map((card) => {
          const selected = selectedIds.includes(card.id);
          const disabled = !selected && disabledIds.includes(card.id);
          const isOpen = expanded.has(card.id);
          return (
            <div
              key={card.id}
              className={`flex flex-col border p-3 text-left transition-colors ${
                selected ? styles.selected : styles.card
              } ${disabled ? 'opacity-50' : ''}`}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => onToggle(card.id)}
                className="text-left disabled:cursor-not-allowed"
                aria-pressed={selected}
              >
                <div className={`flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider ${styles.meta}`}>
                  <span>
                    {domainName(card.domain)}
                    {card.type ? ` · ${card.type}` : ''}
                  </span>
                  <span>Lv {card.level}</span>
                </div>
                <p className={`mt-1 font-display font-semibold ${styles.name}`}>
                  {selected ? '✓ ' : ''}
                  {card.name}
                </p>
              </button>
              <FormattedText
                source={card.description}
                className={`mt-1 font-serif text-xs leading-relaxed ${styles.body} ${
                  isOpen ? '' : 'max-h-[4.9em] overflow-hidden'
                }`}
              />
              <div className={`mt-1.5 flex items-center justify-between text-[11px] ${styles.meta}`}>
                <button
                  type="button"
                  onClick={() => toggleExpanded(card.id)}
                  className={styles.link}
                >
                  {isOpen ? 'Show less' : 'Read card'}
                </button>
                {card.recallCost != null && <span>Recall {card.recallCost}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
