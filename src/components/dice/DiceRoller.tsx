import { useState } from 'react';
import {
  createDiceRoll,
  DIE_SIDES,
  formatDiceNotation,
  supportsAdvantage,
  type DieSides,
} from '../../lib/dice';
import type { DiceRoll, RollAdvantage } from '../../types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';

interface DiceRollerProps {
  onRoll: (roll: DiceRoll) => void;
  rollerName: string;
  campaignId: string;
  sessionId: string;
  isDm?: boolean;
  characterId?: string;
}

export function DiceRoller({
  onRoll,
  rollerName,
  campaignId,
  sessionId,
  isDm = false,
  characterId,
}: DiceRollerProps) {
  const [count, setCount] = useState(2);
  const [sides, setSides] = useState<DieSides>(12);
  const [modifier, setModifier] = useState(0);
  const [label, setLabel] = useState('');
  const [secret, setSecret] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [advantage, setAdvantage] = useState<RollAdvantage | null>(null);

  const safeCount = Math.max(1, count || 1);
  const notation = formatDiceNotation(safeCount, sides);
  const isDuality = safeCount === 2 && sides === 12;
  const advantageAvailable = supportsAdvantage(safeCount, sides);
  const appliedAdvantage = advantageAvailable ? advantage : null;
  const advantageSuffix = appliedAdvantage
    ? isDuality
      ? appliedAdvantage === 'advantage' ? ' + d6' : ' − d6'
      : appliedAdvantage === 'advantage' ? ' (adv)' : ' (dis)'
    : '';

  const handleRoll = () => {
    setRolling(true);

    setTimeout(() => {
      setRolling(false);
      onRoll(
        createDiceRoll({
          campaignId,
          sessionId,
          rollerName,
          modifier,
          label: label || undefined,
          secret: isDm && secret,
          isDm,
          characterId,
          count: Math.max(1, Math.min(99, count || 1)),
          sides,
          advantage: appliedAdvantage ?? undefined,
        }),
      );
      // Advantage is situational: clear it so the next roll starts neutral.
      setAdvantage(null);
    }, 600);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Count"
          type="number"
          min={1}
          max={99}
          value={count}
          onChange={(e) => setCount(parseInt(e.target.value, 10) || 1)}
        />
        <Select
          label="Die"
          value={sides}
          onChange={(e) => setSides(Number(e.target.value) as DieSides)}
        >
          {DIE_SIDES.map((s) => (
            <option key={s} value={s}>
              d{s}
            </option>
          ))}
        </Select>
      </div>
      <Input
        label="Modifier"
        type="number"
        value={modifier}
        onChange={(e) => setModifier(parseInt(e.target.value) || 0)}
      />
      <Input
        label="Label (optional)"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="e.g. Attack roll"
      />
      <div>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Advantage">
          {(['advantage', 'disadvantage'] as const).map((mode) => {
            const active = appliedAdvantage === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={!advantageAvailable}
                aria-pressed={active}
                onClick={() => setAdvantage(active ? null : mode)}
                className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? mode === 'advantage'
                      ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200'
                      : 'border-red-500/70 bg-red-950/50 text-red-200'
                    : 'border-slate-600 bg-slate-900/60 text-slate-300 hover:border-slate-400'
                }`}
              >
                {mode === 'advantage' ? 'Advantage' : 'Disadvantage'}
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-center text-[11px] text-slate-400">
          {!advantageAvailable
            ? 'Advantage works on duality dice (2d12) or a single die.'
            : isDuality
              ? 'Adds or subtracts a d6 from the total.'
              : 'Rolls twice and keeps the higher or lower result.'}
        </p>
      </div>
      {isDm && (
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={secret}
            onChange={(e) => setSecret(e.target.checked)}
            className="rounded border-slate-600 bg-slate-800 text-purple-500 focus:ring-purple-500/50"
          />
          Roll secretly
        </label>
      )}
      <Button onClick={handleRoll} disabled={rolling} className="w-full">
        {rolling ? 'Rolling...' : `Roll ${notation}${advantageSuffix}`}
      </Button>
      {count === 2 && sides === 12 && (
        <p className="text-center text-[11px] text-slate-400">
          Duality dice{isDm ? ' (no Hope/Fear for DM)' : ' — Hope or Fear on result'}
        </p>
      )}
    </div>
  );
}
