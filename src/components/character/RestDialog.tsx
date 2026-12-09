import { useState } from 'react';
import type { Character } from '../../types';
import { applyRest, downtimeMoves, type DowntimeMoveId, type RestKind } from '../../lib/rest';
import { Button } from '../ui/Button';
import { Popup } from '../ui/Popup';

interface RestDialogProps {
  open: boolean;
  character: Character;
  onClose: () => void;
  onApply: (character: Character) => Promise<void> | void;
}

/** Short/long rest: pick two downtime moves (the same move may be picked twice). */
export function RestDialog({ open, character, onClose, onApply }: RestDialogProps) {
  const [kind, setKind] = useState<RestKind>('short');
  const [moves, setMoves] = useState<[DowntimeMoveId | '', DowntimeMoveId | '']>(['', '']);
  const [preparingTogether, setPreparingTogether] = useState(false);
  const [log, setLog] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);

  const options = downtimeMoves(kind);
  const ready = moves[0] !== '' && moves[1] !== '';
  const prepareChosen = moves.includes('prepare');

  const reset = () => {
    setMoves(['', '']);
    setPreparingTogether(false);
    setLog(null);
  };

  const close = () => {
    reset();
    setKind('short');
    onClose();
  };

  const handleRest = async () => {
    if (!ready) return;
    setSaving(true);
    const outcome = applyRest(character, kind, moves as DowntimeMoveId[], { preparingTogether });
    try {
      await onApply(outcome.character);
      setLog(outcome.log);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popup open={open} onClose={close} title={`Rest — ${character.name}`} size="md">
      {log ? (
        <div className="space-y-3">
          <p className="font-display text-sm font-semibold text-amber-200">
            {kind === 'short' ? 'Short rest' : 'Long rest'} complete
          </p>
          <ul className="space-y-1 font-serif text-sm text-slate-100">
            {log.map((line, i) => (
              <li key={i}>✦ {line}</li>
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            The GM gains {kind === 'short' ? '1d4' : '1d4 + number of PCs'} Fear for this rest.
          </p>
          <div className="flex justify-end">
            <Button onClick={close}>Done</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['short', 'long'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(k);
                  setMoves(['', '']);
                }}
                className={`border px-3 py-2 text-left transition-colors ${
                  kind === k ? 'border-amber-500 bg-amber-950/40' : 'border-slate-600 bg-slate-800/40 hover:border-slate-400'
                }`}
              >
                <p className="font-display text-sm font-semibold text-slate-100">
                  {k === 'short' ? 'Short Rest' : 'Long Rest'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {k === 'short' ? 'About an hour. Moves clear 1d4 + Tier.' : 'Several hours. Moves clear everything.'}
                </p>
              </button>
            ))}
          </div>

          <p className="text-sm text-slate-400">
            Choose two downtime moves. You can pick the same move twice.
          </p>

          {[0, 1].map((slot) => (
            <div key={slot}>
              <p className="mb-1 font-display text-xs uppercase tracking-wider text-slate-400">
                Move {slot + 1}
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {options.map((m) => {
                  const active = moves[slot] === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const next = [...moves] as typeof moves;
                        next[slot] = active ? '' : m.id;
                        setMoves(next);
                      }}
                      className={`border px-2.5 py-1.5 text-left transition-colors ${
                        active ? 'border-amber-500 bg-amber-950/40' : 'border-slate-600 bg-slate-800/40 hover:border-slate-400'
                      }`}
                    >
                      <p className="text-sm font-medium text-slate-100">{m.name}</p>
                      <p className="text-[11px] text-slate-400">{m.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {prepareChosen && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-100">
              <input
                type="checkbox"
                checked={preparingTogether}
                onChange={(e) => setPreparingTogether(e.target.checked)}
              />
              Preparing together with the party (2 Hope instead of 1)
            </label>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button onClick={handleRest} disabled={!ready || saving}>
              {saving ? 'Resting…' : `Take ${kind === 'short' ? 'Short' : 'Long'} Rest`}
            </Button>
          </div>
        </div>
      )}
    </Popup>
  );
}
