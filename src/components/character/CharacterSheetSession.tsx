import { useState } from 'react';
import type { Character, Ability, DomainCard, TraitId, SessionCondition } from '../../types';
import { SessionConditionTags } from '../session/SessionConditionTags';
import type { CatalogEntry } from '../../lib/equipment';
import { formatWealth, type WealthUnit } from '../../lib/wealth';
import {
  crafterStage,
  effectiveEvasion,
  instrumentExperiences,
  traitBonuses as traitBonusesFromInstruments,
} from '../../lib/crafter';
import { LevelUpWizard } from './LevelUpWizard';
import { canInitiateLevelUp } from '../../lib/levelUp';
import { stageLabel } from '../../lib/subclasses';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Textarea';
import { TickTrack } from '../ui/TickTrack';
import { EquipmentPanel } from './EquipmentPanel';
import { WealthPanel } from './WealthPanel';
import { CrafterWorkshop } from './CrafterWorkshop';
import traits from '../../config/daggerheart/traits.json';
import domains from '../../config/daggerheart/domains.json';
import { CHARACTER_HOPE_MAX } from '../../lib/hopeFear';
import { FormattedText } from '../ui/FormattedText';
import { ExpandableImage } from '../ui/ImageLightbox';
import { ExpandableText } from '../ui/ExpandableText';

interface CharacterSheetSessionProps {
  char: Character;
  party?: Character[];
  canEdit: boolean;
  isDm: boolean;
  saving: boolean;
  cls?: { id: string; name: string; domains: string[]; hopeFeature?: string };
  ancestry?: { name: string; description: string; abilities: string[] };
  community?: { name: string; feature: string };
  transformation?: { name: string; description: string; abilities: { name: string; description: string }[] };
  subclass?: { name: string };
  hopeFeature?: string;
  availableDomainCardsForDm: { id: string; name: string }[];
  onAdjustHp: (delta: number) => void;
  onAdjustStress: (delta: number) => void;
  onAdjustHope: (delta: number) => void;
  onAdjustWealth: (unit: WealthUnit, delta: number) => boolean;
  onToggleArmorSlot: (index: number) => void;
  onAdjustExtraArmorSlots?: (delta: number) => void;
  onUpdateCrafter?: (partial: Partial<Character>) => void;
  onUpdateDescription: (description: string) => void;
  onUpdateNotes: (notes: string) => void;
  onDmLevelUp: () => void;
  onCancelLevelUp: () => void;
  onLevelUpComplete: (character: Character) => Promise<void>;
  /** Opens the short/long rest dialog. */
  onRest?: () => void;
  onAddDomainCard: (cardId: string) => void;
  onRemoveDomainCard?: (cardId: string) => void;
  catalogOptions: CatalogEntry[];
  onAddCatalogItem: (entryKey: string) => void;
  onAddCustomItem?: (name: string, description?: string) => void;
  onEquipWeapon: (inventoryItemId: string, slot: 'primary' | 'secondary') => void;
  onUnequipWeapon: (slot: 'primary' | 'secondary') => void;
  onEquipArmor: (inventoryItemId: string) => void;
  onUnequipArmor: () => void;
  onRemoveInventoryItem: (inventoryItemId: string) => void;
  onTraitRoll?: (traitName: string, modifier: number) => void;
  onWeaponAttack?: (label: string, modifier: number) => void;
  onWeaponDamage?: (label: string, count: number, sides: number, modifier: number) => void;
  sessionConditions?: SessionCondition[];
  onToggleSessionCondition?: (condition: SessionCondition) => void;
}

export function CharacterSheetSession({
  char,
  party = [],
  canEdit,
  isDm,
  saving,
  cls,
  ancestry,
  community,
  transformation,
  subclass,
  hopeFeature,
  availableDomainCardsForDm,
  onAdjustHp,
  onAdjustStress,
  onAdjustHope,
  onAdjustWealth,
  onToggleArmorSlot,
  onAdjustExtraArmorSlots,
  onUpdateCrafter,
  onUpdateDescription,
  onUpdateNotes,
  onDmLevelUp,
  onCancelLevelUp,
  onLevelUpComplete,
  onRest,
  onAddDomainCard,
  onRemoveDomainCard,
  catalogOptions,
  onAddCatalogItem,
  onAddCustomItem,
  onEquipWeapon,
  onUnequipWeapon,
  onEquipArmor,
  onUnequipArmor,
  onRemoveInventoryItem,
  onTraitRoll,
  onWeaponAttack,
  onWeaponDamage,
  sessionConditions = [],
  onToggleSessionCondition,
}: CharacterSheetSessionProps) {
  const [showLevelUpWizard, setShowLevelUpWizard] = useState(false);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const partyRoster = party.length > 0 ? party : [char];
  const isCrafter = !!crafterStage(char);
  const instrumentTraitBonuses = traitBonusesFromInstruments(char.id, partyRoster);
  const displayedEvasion = effectiveEvasion(char, partyRoster);
  const evasionInstrumentBonus = displayedEvasion - char.evasion;
  const grantedExperiences = instrumentExperiences(char.id, partyRoster);

  return (
    <div className="paper-sheet-compact space-y-3 p-3 text-sm">
      {char.pendingLevelUp && (
        <div className="border border-oxblood/40 bg-oxblood/8 p-3">
          <p className="font-display text-xs font-semibold tracking-wide text-oxblood">Level Up Available</p>
          <p className="mt-1 text-[11px] text-ink-muted">
            Advance to Level {char.pendingLevelUp.targetLevel}
          </p>
          <div className="mt-2 flex gap-2">
            {canEdit && (
              <Button size="sm" className="flex-1" onClick={() => setShowLevelUpWizard(true)}>
                Complete
              </Button>
            )}
            {isDm && (
              <Button size="sm" variant="ghost" onClick={onCancelLevelUp} disabled={saving}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      )}

      {showLevelUpWizard && char.pendingLevelUp && (
        <LevelUpWizard
          character={char}
          onComplete={async (c) => {
            await onLevelUpComplete(c);
            setShowLevelUpWizard(false);
          }}
          onCancel={() => setShowLevelUpWizard(false)}
        />
      )}

      {/* Identity */}
      <div className="flex items-start gap-2.5">
        {char.imageUrl ? (
          <ExpandableImage
            src={char.imageUrl}
            alt={char.name}
            frameClassName="h-12 w-10 shrink-0 rotate-[-1deg] cursor-zoom-in bg-parchment p-0.5 shadow-sm"
          >
            <img src={char.imageUrl} alt={char.name} className="h-full w-full object-cover" />
          </ExpandableImage>
        ) : (
          <div className="flex h-12 w-10 shrink-0 rotate-[-1deg] items-center justify-center border border-ink/20 font-display text-lg text-oxblood/50">
            {char.name.charAt(0)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold text-ink">{char.name}</p>
          <p className="text-[11px] text-oxblood">
            Lv {char.level} {cls?.name}
            {subclass && ` · ${subclass.name} (${stageLabel(char.subclassStage)})`}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {ancestry && <Chip label={ancestry.name} />}
            {community && <Chip label={community.name} />}
            {transformation && <Chip label={transformation.name} accent />}
          </div>
          {!canEdit && char.description && (
            <ExpandableText lines={3} className="mt-1 text-[11px] italic leading-relaxed text-ink-muted">
              {char.description}
            </ExpandableText>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-1">
          {isDm && canInitiateLevelUp(char) && (
            <Button size="sm" onClick={onDmLevelUp} disabled={saving}>
              Lv↑
            </Button>
          )}
          {onRest && (
            <Button size="sm" variant="secondary" onClick={onRest} disabled={saving}>
              Rest
            </Button>
          )}
        </div>
      </div>

      {(sessionConditions.length > 0 || (isDm && onToggleSessionCondition)) && (
        <SessionConditionTags
          active={sessionConditions}
          isDm={isDm}
          onToggle={onToggleSessionCondition}
        />
      )}

      {canEdit && (
        <Textarea
          label="Description"
          value={char.description ?? ''}
          onChange={(e) => onUpdateDescription(e.target.value)}
          placeholder="Appearance, personality, backstory..."
          className="min-h-16 text-xs"
          rows={3}
        />
      )}

      <SessionSection title="Wealth" aside={formatWealth(char.wealth)} defaultOpen>
        <WealthPanel
          wealth={char.wealth}
          canEdit={canEdit}
          compact
          onAdjust={onAdjustWealth}
        />
      </SessionSection>

      {/* Equipment */}
      <SessionSection title="Equipment" defaultOpen>
        <EquipmentPanel
          char={char}
          canEdit={canEdit}
          compact
          isDm={isDm}
          catalogOptions={catalogOptions}
          traitBonuses={instrumentTraitBonuses}
          onAddCatalogItem={onAddCatalogItem}
          onAddCustomItem={onAddCustomItem}
          onEquipWeapon={onEquipWeapon}
          onUnequipWeapon={onUnequipWeapon}
          onEquipArmor={onEquipArmor}
          onUnequipArmor={onUnequipArmor}
          onRemoveInventoryItem={onRemoveInventoryItem}
          onWeaponAttack={onWeaponAttack}
          onWeaponDamage={onWeaponDamage}
        />
      </SessionSection>

      <div className="grid grid-cols-2 gap-2 border-y border-ink/15 py-2">
        <SessionResource label="HP" current={char.hp.current} max={char.hp.max} color="text-oxblood" variant="dot" onAdjust={canEdit ? onAdjustHp : undefined} />
        <SessionResource label="Stress" current={char.stress.current} max={char.stress.max} color="text-stress" variant="box" onAdjust={canEdit ? onAdjustStress : undefined} />
        <SessionResource label="Hope" current={char.hope} max={CHARACTER_HOPE_MAX} color="text-hope" variant="diamond" onAdjust={canEdit ? onAdjustHope : undefined} />
        <div className="px-2 py-1.5 text-center">
          <p className="font-display text-[10px] uppercase tracking-[0.16em] text-ink-faint">Evasion</p>
          <p className="font-display text-lg font-semibold text-ink">{displayedEvasion}</p>
          {evasionInstrumentBonus > 0 && (
            <p className="text-[10px] text-ink-faint">+{evasionInstrumentBonus} instrument</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="font-display text-[10px] uppercase tracking-[0.16em] text-ink-faint">Proficiency</span>
        <TickTrack current={char.proficiency} max={6} variant="dot" className="text-oxblood" />
      </div>

      <SessionSection title="Armor & Thresholds" defaultOpen>
        <p className="mb-2 text-[11px] text-ink-muted">
          Score <span className="font-semibold text-ink">{char.armorScore}</span>
          {char.armorName && <span className="text-ink-faint"> · {char.armorName}</span>}
        </p>
        {(char.armorSlots.max > 0 || (canEdit && onAdjustExtraArmorSlots)) && (
        <div className="mb-2">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <p className="text-[10px] text-ink-faint">
              Armor slots ({char.armorSlots.marked}/{char.armorSlots.max})
            </p>
            {canEdit && onAdjustExtraArmorSlots && (
              <span className="inline-flex items-center gap-1 text-[11px] text-ink">
                <button
                  type="button"
                  onClick={() => onAdjustExtraArmorSlots(-1)}
                  disabled={(char.extraArmorSlots ?? 0) <= 0}
                  className="text-ink-faint hover:text-ink disabled:opacity-30"
                  title="Remove an extra armor slot"
                >
                  −
                </button>
                <span>{char.extraArmorSlots ?? 0} extra</span>
                <button
                  type="button"
                  onClick={() => onAdjustExtraArmorSlots(1)}
                  className="text-ink-faint hover:text-ink"
                  title="Add an extra armor slot"
                >
                  +
                </button>
              </span>
            )}
          </div>
          {char.armorSlots.max > 0 && (
            <div className="flex flex-wrap gap-1 text-oxblood">
              {Array.from({ length: char.armorSlots.max }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => onToggleArmorSlot(i)}
                  className={`tick tick-box ${
                    i < char.armorSlots.marked ? 'tick-filled' : ''
                  } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                />
              ))}
            </div>
          )}
        </div>
        )}
        <div className="grid grid-cols-2 gap-1.5">
          <div className="border border-ink/15 p-2 text-center">
            <p className="font-display text-[10px] uppercase tracking-wide text-stress">Major</p>
            <p className="font-display text-lg font-semibold text-ink">{char.damageThresholds.major}</p>
          </div>
          <div className="border border-ink/15 p-2 text-center">
            <p className="font-display text-[10px] uppercase tracking-wide text-oxblood">Severe</p>
            <p className="font-display text-lg font-semibold text-ink">{char.damageThresholds.severe}</p>
          </div>
        </div>
      </SessionSection>

      <SessionSection title="Traits" defaultOpen>
        <div className="grid grid-cols-2 gap-1">
          {traits.map((t) => {
            const traitId = t.id as TraitId;
            const marked = char.markedTraits.includes(traitId);
            const bonus = instrumentTraitBonuses[traitId] ?? 0;
            const val = char.traits[traitId] + bonus;
            const clickable = !!onTraitRoll;
            const Tag = clickable ? 'button' : 'div';
            return (
              <Tag
                key={t.id}
                type={clickable ? 'button' : undefined}
                onClick={clickable ? () => onTraitRoll(t.name, val) : undefined}
                title={clickable ? `Roll ${t.name}` : undefined}
                className={`relative flex w-full items-center justify-between border border-ink/15 px-2 py-1.5 pr-6 ${
                  marked ? 'border-oxblood/40 bg-oxblood/8' : ''
                } ${
                  clickable
                    ? 'cursor-pointer transition-colors hover:border-oxblood/30'
                    : ''
                }`}
              >
                <span className="truncate text-[11px] text-ink-muted">
                  {t.name}
                  {bonus > 0 ? ` (+${bonus})` : ''}
                </span>
                <span className="font-display text-sm font-semibold text-ink">
                  {val >= 0 ? '+' : ''}
                  {val}
                </span>
                {marked && (
                  <span
                    className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center border border-oxblood bg-oxblood text-[8px] text-parchment"
                    title="Marked"
                  >
                    ✓
                  </span>
                )}
              </Tag>
            );
          })}
        </div>
      </SessionSection>

      {char.domainCards.length > 0 && (
        <SessionSection title={`Domain Cards (${char.domainCards.length})`}>
          <div className="space-y-1">
            {char.domainCards.map((card) => (
              <DomainCardRow
                key={card.id}
                card={card}
                expanded={expandedCardId === card.id}
                onToggle={() => setExpandedCardId(expandedCardId === card.id ? null : card.id)}
                onRemove={
                  onRemoveDomainCard
                    ? () => {
                        onRemoveDomainCard(card.id);
                        if (expandedCardId === card.id) setExpandedCardId(null);
                      }
                    : undefined
                }
              />
            ))}
          </div>
          {isDm && availableDomainCardsForDm.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-ink/15 pt-2">
              <p className="text-[10px] text-ink-faint">Add card (DM)</p>
              {availableDomainCardsForDm.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onAddDomainCard(c.id)}
                  className="block w-full truncate border border-ink/15 px-2 py-1 text-left text-[11px] text-ink hover:bg-black/5"
                >
                  + {c.name}
                </button>
              ))}
            </div>
          )}
        </SessionSection>
      )}

      {hopeFeature && (
        <SessionSection title="Hope Feature">
          <p className="text-[11px] leading-relaxed text-ink">{hopeFeature}</p>
          {cls && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {cls.domains.map((d) => {
                const domain = domains.find((dom) => dom.id === d);
                return <Chip key={d} label={domain?.name ?? d} />;
              })}
            </div>
          )}
        </SessionSection>
      )}

      {char.abilities.length > 0 && (
        <SessionSection title="Abilities">
          <AbilityList abilities={char.abilities} compact />
        </SessionSection>
      )}

      {(ancestry || community) && (
        <SessionSection title="Background">
          {ancestry && (
            <div className="mb-2">
              <p className="text-[11px] font-medium text-oxblood">{ancestry.name}</p>
              <ul className="mt-0.5 space-y-0.5">
                {ancestry.abilities.map((ab) => (
                  <li key={ab} className="text-[11px] text-ink-muted">· {ab}</li>
                ))}
              </ul>
            </div>
          )}
          {community && (
            <div>
              <p className="text-[11px] font-medium text-oxblood">{community.name}</p>
              <p className="text-[11px] text-ink-muted">{community.feature}</p>
            </div>
          )}
        </SessionSection>
      )}

      {transformation && (
        <SessionSection title="Transformation">
          <p className="text-[11px] text-ink-muted">{transformation.description}</p>
          <ul className="mt-1 space-y-0.5">
            {transformation.abilities.map((ab) => (
              <li key={ab.name} className="text-[11px] text-ink-muted">
                <span className="text-oxblood">{ab.name}:</span> {ab.description}
              </li>
            ))}
          </ul>
        </SessionSection>
      )}

      {isCrafter && (
        <SessionSection title="Crafter Workshop" defaultOpen>
          <CrafterWorkshop
            char={char}
            party={partyRoster}
            canEdit={canEdit && !!onUpdateCrafter}
            compact
            onChange={(partial) => onUpdateCrafter?.(partial)}
          />
        </SessionSection>
      )}

      {(char.experienceEntries.some((e) => e.name.trim()) || grantedExperiences.length > 0) && (
        <SessionSection title="Experiences">
          <div className="space-y-1">
            {char.experienceEntries.filter((e) => e.name.trim()).map((exp) => (
              <div key={exp.name} className="flex items-center justify-between border-b border-ink/15 px-1 py-1">
                <span className="truncate text-[11px] italic text-ink">{exp.name}</span>
                <span className="text-[11px] text-ink-faint">+{exp.bonus}</span>
              </div>
            ))}
            {grantedExperiences.map((exp) => (
              <div
                key={`inst-${exp.instrumentName}-${exp.name}`}
                className="border-b border-ink/15 px-1 py-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] italic text-ink">{exp.name}</span>
                  <span className="text-[11px] text-ink-faint">+{exp.bonus}</span>
                </div>
                <p className="truncate text-[10px] text-ink-faint">
                  from {exp.instrumentName} ({exp.crafterName})
                </p>
              </div>
            ))}
          </div>
        </SessionSection>
      )}

      {canEdit && (
        <div className="space-y-2 border-t border-ink/15 pt-3">
          <Textarea
            label="Notes"
            value={char.notes ?? ''}
            onChange={(e) => onUpdateNotes(e.target.value)}
            className="min-h-16 text-xs"
          />
          {saving && (
            <p className="text-center text-[10px] text-ink-faint">Saving…</p>
          )}
        </div>
      )}
    </div>
  );
}

function SessionSection({
  title,
  aside,
  children,
  defaultOpen = false,
}: {
  title: string;
  aside?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-ink/15">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
      >
        <span className="font-display text-xs font-semibold tracking-wide text-oxblood">{title}</span>
        <span className="ml-auto flex min-w-0 items-center gap-2">
          {aside && (
            <span className="truncate text-[10px] font-medium text-brass">{aside}</span>
          )}
          <span className="text-[10px] text-ink-faint">{open ? '▾' : '▸'}</span>
        </span>
      </button>
      {open && <div className="border-t border-ink/10 px-2.5 pb-2.5">{children}</div>}
    </div>
  );
}

function SessionResource({
  label,
  current,
  max,
  color,
  onAdjust,
  variant = 'dot',
}: {
  label: string;
  current: number;
  max: number;
  color: string;
  onAdjust?: (delta: number) => void;
  variant?: 'dot' | 'box' | 'diamond';
}) {
  return (
    <div className={`px-2 py-1.5 text-center ${color}`}>
      <p className="font-display text-[10px] uppercase tracking-[0.16em]">{label}</p>
      <TickTrack current={current} max={max} variant={variant} className="mt-1" />
      <div className="flex items-center justify-center gap-1">
        {onAdjust && (
          <button type="button" onClick={() => onAdjust(-1)} className="px-0.5 text-xs text-ink-faint hover:text-ink">−</button>
        )}
        <span className="font-display text-lg font-semibold">{current}/{max}</span>
        {onAdjust && (
          <button type="button" onClick={() => onAdjust(1)} className="px-0.5 text-xs text-ink-faint hover:text-ink">+</button>
        )}
      </div>
    </div>
  );
}

function DomainCardRow({
  card,
  expanded,
  onToggle,
  onRemove,
}: {
  card: DomainCard;
  expanded: boolean;
  onToggle: () => void;
  onRemove?: () => void;
}) {
  const domain = domains.find((d) => d.id === card.domainId);
  return (
    <div className="border border-ink/15">
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center justify-between text-left">
          <span className="truncate text-[11px] font-medium text-ink">{card.name}</span>
          <span className="ml-1 shrink-0 text-[10px] text-ink-faint">L{card.level}</span>
        </button>
        {onRemove && (
          <button
            type="button"
            title="Remove from hand"
            onClick={onRemove}
            className="shrink-0 px-1 text-[11px] text-ink-faint hover:text-oxblood"
          >
            ×
          </button>
        )}
      </div>
      {expanded && (
        <div className="border-t border-ink/10 px-2 py-1.5">
          <p className="text-[10px] text-ink-faint">{domain?.name ?? card.domainId} · {card.type ?? 'ability'}</p>
          <FormattedText
            source={card.description}
            className="mt-0.5 text-[11px] leading-relaxed text-ink-muted"
          />
          {card.recallCost != null && (
            <p className="mt-0.5 text-[10px] text-ink-faint">Recall: {card.recallCost} Stress</p>
          )}
        </div>
      )}
    </div>
  );
}

function AbilityList({ abilities, compact }: { abilities: Ability[]; compact?: boolean }) {
  return (
    <div className="space-y-1">
      {abilities.map((a, i) => (
        <div key={a.id ?? i} className="border-b border-ink/10 px-1 py-1.5">
          <p className="text-[11px] font-medium text-ink">{a.name}</p>
          {!compact && <p className="text-[11px] text-ink-muted">{a.description}</p>}
          {compact && (
            <ExpandableText className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">
              {a.description}
            </ExpandableText>
          )}
        </div>
      ))}
    </div>
  );
}

function Chip({ label, accent }: { label: string; accent?: boolean }) {
  return (
    <span
      className={`border px-1.5 py-0.5 font-display text-[10px] tracking-wide ${
        accent
          ? 'border-hope/40 text-hope'
          : 'border-ink/20 text-ink-muted'
      }`}
    >
      {label}
    </span>
  );
}
