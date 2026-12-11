import advancementsConfig from "../config/daggerheart/advancements.json";
import classes from "../config/daggerheart/classes.json";
import domainCardsCatalog from "../config/daggerheart/domain-cards.json";
import type {
  AdvancementTier,
  Character,
  DomainCard,
  ExperienceEntry,
  LevelUpChoice,
  MulticlassInfo,
  PendingLevelUp,
  Tier,
  TraitId,
  WeaponDamage,
} from "../types";
import { armorSlotsWithExtra, computeArmorStats } from "./characterArmor";
import {
  featuresForStage,
  getSubclassTracks,
  getSubclassUpgradeTargets,
  hasMastery,
  nextSubclassStage,
} from "./subclasses";

export interface AdvancementDefinition {
  id: string;
  name: string;
  description: string;
  totalSlots: number;
  pickCost: number;
}

const MILESTONE_LEVELS = advancementsConfig.milestoneLevels as number[];
const ADVANCEMENTS = advancementsConfig.advancements as AdvancementDefinition[];
const TIER_ADVANCEMENTS = advancementsConfig.tierAdvancements as Record<
  string,
  string[]
>;

/** Game tier for a level: Tier 1 = level 1, Tier 2 = 2–4, Tier 3 = 5–7, Tier 4 = 8–10. */
export function getTierForLevel(level: number): Tier {
  if (level <= 1) return 1;
  if (level <= 4) return 2;
  if (level <= 7) return 3;
  return 4;
}

/** Advancement block a level draws from (1 = Tier 2 options, 2 = Tier 3, 3 = Tier 4). */
export function getAdvancementTierForLevel(level: number): AdvancementTier {
  if (level <= 4) return 1;
  if (level <= 7) return 2;
  return 3;
}

/** Game tier shown to players for an advancement block. */
export function advancementTierLabel(tier: AdvancementTier): string {
  return `Tier ${tier + 1}`;
}

export function isMilestoneLevel(level: number): boolean {
  return MILESTONE_LEVELS.includes(level);
}

export function slotKey(tier: AdvancementTier, advancementId: string): string {
  return `${tier}:${advancementId}`;
}

export function getAdvancementDef(
  id: string,
): AdvancementDefinition | undefined {
  return ADVANCEMENTS.find((a) => a.id === id);
}

export function getMarkedSlots(
  char: Character,
  tier: AdvancementTier,
  advancementId: string,
): number {
  return char.advancementSlots[slotKey(tier, advancementId)] ?? 0;
}

export function hasAvailableSlot(
  char: Character,
  tier: AdvancementTier,
  advancementId: string,
): boolean {
  const def = getAdvancementDef(advancementId);
  if (!def) return false;
  return getMarkedSlots(char, tier, advancementId) < def.totalSlots;
}

export function isAdvancementDisabled(
  char: Character,
  tier: AdvancementTier,
  advancementId: string,
): boolean {
  return char.disabledAdvancements.includes(slotKey(tier, advancementId));
}

export interface AvailableAdvancement {
  def: AdvancementDefinition;
  tier: AdvancementTier;
}

export function getAvailableAdvancements(
  char: Character,
  newLevel: number,
): AvailableAdvancement[] {
  const currentTier = getAdvancementTierForLevel(newLevel);
  const available: AvailableAdvancement[] = [];

  for (
    let tier = 1 as AdvancementTier;
    tier <= currentTier;
    tier = (tier + 1) as AdvancementTier
  ) {
    const ids = TIER_ADVANCEMENTS[String(tier)] ?? [];
    for (const id of ids) {
      const def = getAdvancementDef(id);
      if (!def) continue;
      if (isAdvancementDisabled(char, tier, id)) continue;
      if (!hasAvailableSlot(char, tier, id)) continue;

      if (id === "subclass-upgrade") {
        if (getSubclassUpgradeTargets(char, newLevel).length === 0) continue;
      }
      if (id === "multiclass") {
        if (char.multiclass) continue;
      }

      available.push({ def, tier });
    }
  }

  return available;
}

export function canInitiateLevelUp(char: Character): boolean {
  return char.level < 10 && !char.pendingLevelUp;
}

export function initiateLevelUp(char: Character): Character {
  if (!canInitiateLevelUp(char)) return char;
  const pending: PendingLevelUp = {
    targetLevel: char.level + 1,
    initiatedAt: Date.now(),
  };
  return { ...char, pendingLevelUp: pending };
}

export function cancelLevelUp(char: Character): Character {
  const { pendingLevelUp: _, ...rest } = char;
  return rest as Character;
}

export function incrementWeaponDamage(
  damage: WeaponDamage | undefined,
): WeaponDamage | undefined {
  if (!damage) return damage;
  return { ...damage, count: damage.count + 1 };
}

export type DomainCardCatalogEntry = (typeof domainCardsCatalog)[number];

/**
 * Domain cards a character can take at a level: their class domains up to their
 * level, plus their multiclass domain up to half their level. Owned cards excluded.
 */
export function getDomainCardOptions(
  char: Character,
  newLevel: number,
): DomainCardCatalogEntry[] {
  const owned = new Set(char.domainCards.map((c) => c.id));
  const cls = classes.find((c) => c.id === char.classId);
  const classDomains = cls?.domains ?? [];
  const multiclassDomain = char.multiclass?.domainId;
  const multiclassMax = Math.floor(newLevel / 2);

  return domainCardsCatalog.filter((c) => {
    if (owned.has(c.id)) return false;
    if (classDomains.includes(c.domain) && c.level <= newLevel) return true;
    return c.domain === multiclassDomain && c.level <= multiclassMax;
  });
}

function markAdvancementSlot(
  slots: Record<string, number>,
  tier: AdvancementTier,
  advancementId: string,
): Record<string, number> {
  const key = slotKey(tier, advancementId);
  return { ...slots, [key]: (slots[key] ?? 0) + 1 };
}

function disableAdvancement(
  disabled: string[],
  tier: AdvancementTier,
  advancementId: string,
): string[] {
  const key = slotKey(tier, advancementId);
  return disabled.includes(key) ? disabled : [...disabled, key];
}

function applySubclassUpgrade(
  char: Character,
  tier: AdvancementTier,
  source: "primary" | "multiclass" = "primary",
): Character {
  const track = getSubclassTracks(char).find((t) => t.source === source);
  if (!track) return char;

  const next = nextSubclassStage(track.stage);
  if (!next) return char;
  if (next === "mastery" && hasMastery(char)) return char;

  const newAbilities = [
    ...char.abilities,
    ...featuresForStage(track.subclass, next).map((feature) => ({
      id: feature.id ?? crypto.randomUUID(),
      name: `${track.name}: ${feature.name}`,
      description: feature.description,
    })),
  ];

  const updated =
    source === "multiclass" && char.multiclass
      ? { ...char, multiclass: { ...char.multiclass, subclassStage: next } }
      : { ...char, subclassStage: next };

  return {
    ...updated,
    abilities: newAbilities,
    disabledAdvancements: disableAdvancement(
      char.disabledAdvancements,
      tier,
      "multiclass",
    ),
    advancementSlots: markAdvancementSlot(
      char.advancementSlots,
      tier,
      "subclass-upgrade",
    ),
  };
}

function applyMulticlass(
  char: Character,
  tier: AdvancementTier,
  info: MulticlassInfo,
): Character {
  const mcClass = classes.find((c) => c.id === info.classId);
  const mcSubclass = mcClass?.subclasses.find((s) => s.id === info.subclassId);
  if (!mcClass || !mcSubclass) return char;

  let disabled = [...char.disabledAdvancements];
  disabled = disableAdvancement(disabled, tier, "multiclass");
  for (let t = 1; t <= 3; t++) {
    disabled = disableAdvancement(disabled, t as AdvancementTier, "multiclass");
  }

  const newAbilities = [
    ...char.abilities,
    ...mcClass.classFeatures.map((f) => ({
      id: f.id,
      name: `${mcClass.name}: ${f.name}`,
      description: f.description,
    })),
    ...mcSubclass.foundation.map((feature) => ({
      id: feature.id ?? crypto.randomUUID(),
      name: `${mcSubclass.name}: ${feature.name}`,
      description: feature.description,
    })),
  ];

  return {
    ...char,
    multiclass: { ...info, subclassStage: "foundation" },
    abilities: newAbilities,
    disabledAdvancements: disabled,
    advancementSlots: markAdvancementSlot(
      char.advancementSlots,
      tier,
      "multiclass",
    ),
  };
}

export function applyDomainCard(char: Character, cardId: string): Character {
  const catalog = domainCardsCatalog.find((c) => c.id === cardId);
  if (!catalog || char.domainCards.some((c) => c.id === cardId)) return char;
  const card: DomainCard = {
    id: catalog.id,
    domainId: catalog.domain,
    level: catalog.level,
    name: catalog.name,
    description: catalog.description,
    type: catalog.type,
    recallCost: catalog.recallCost,
  };
  return { ...char, domainCards: [...char.domainCards, card] };
}

function applyChoice(char: Character, choice: LevelUpChoice): Character {
  const { advancementId, tier, data } = choice;
  let updated = { ...char };

  switch (advancementId) {
    case "trait-increase": {
      const traits = data?.traits;
      if (!traits) break;
      const newTraits = { ...updated.traits };
      newTraits[traits[0]] += 1;
      newTraits[traits[1]] += 1;
      updated = {
        ...updated,
        traits: newTraits,
        markedTraits: [...updated.markedTraits, traits[0], traits[1]],
      };
      break;
    }
    case "hp-slot":
      updated = {
        ...updated,
        hp: {
          ...updated.hp,
          max: updated.hp.max + 1,
          current: updated.hp.current + 1,
        },
      };
      break;
    case "stress-slot":
      updated = {
        ...updated,
        stress: { ...updated.stress, max: updated.stress.max + 1 },
      };
      break;
    case "experience-boost": {
      const indices = data?.experienceIndices;
      if (!indices) break;
      const entries = [...updated.experienceEntries];
      entries[indices[0]] = {
        ...entries[indices[0]],
        bonus: entries[indices[0]].bonus + 1,
      };
      entries[indices[1]] = {
        ...entries[indices[1]],
        bonus: entries[indices[1]].bonus + 1,
      };
      updated = { ...updated, experienceEntries: entries };
      break;
    }
    case "domain-card": {
      if (data?.domainCardId) {
        updated = applyDomainCard(updated, data.domainCardId);
      }
      break;
    }
    case "evasion":
      updated = { ...updated, evasion: updated.evasion + 1 };
      break;
    case "subclass-upgrade": {
      const tracks = getSubclassTracks(updated).filter((t) =>
        nextSubclassStage(t.stage),
      );
      const source =
        data?.subclassUpgradeSource ??
        (tracks.length === 1 ? tracks[0].source : "primary");
      updated = applySubclassUpgrade(updated, tier, source);
      return updated;
    }
    case "proficiency": {
      let slots = markAdvancementSlot(
        updated.advancementSlots,
        tier,
        "proficiency",
      );
      slots = markAdvancementSlot(slots, tier, "proficiency");
      const nextProficiency = updated.proficiency + 1;
      updated = {
        ...updated,
        proficiency: nextProficiency,
        weaponDamage: incrementWeaponDamage(updated.weaponDamage),
        primaryWeapon: updated.primaryWeapon
          ? {
              ...updated.primaryWeapon,
              damage: incrementWeaponDamage(updated.primaryWeapon.damage)!,
            }
          : undefined,
        secondaryWeapon: updated.secondaryWeapon
          ? {
              ...updated.secondaryWeapon,
              damage: incrementWeaponDamage(updated.secondaryWeapon.damage)!,
            }
          : undefined,
        advancementSlots: slots,
      };
      return updated;
    }
    case "multiclass": {
      if (data?.multiclass) {
        updated = applyMulticlass(updated, tier, data.multiclass);
      }
      return updated;
    }
  }

  if (
    advancementId !== "subclass-upgrade" &&
    advancementId !== "proficiency" &&
    advancementId !== "multiclass"
  ) {
    updated = {
      ...updated,
      advancementSlots: markAdvancementSlot(
        updated.advancementSlots,
        tier,
        advancementId,
      ),
    };
  }

  return updated;
}

export function applyMilestoneBenefits(
  char: Character,
  newLevel: number,
  newExperienceName?: string,
): Character {
  if (!isMilestoneLevel(newLevel)) return char;

  let updated = { ...char, proficiency: char.proficiency + 1 };

  if (newExperienceName?.trim()) {
    const entry: ExperienceEntry = { name: newExperienceName.trim(), bonus: 2 };
    updated = {
      ...updated,
      experienceEntries: [...updated.experienceEntries, entry],
    };
  }

  if (newLevel === 5 || newLevel === 8) {
    updated = { ...updated, markedTraits: [] };
  }

  return updated;
}

export function previewLevelUpChoices(
  char: Character,
  choices: LevelUpChoice[],
): Character {
  let updated = { ...char };
  for (const choice of choices) {
    updated = applyChoice(updated, choice);
  }
  return updated;
}

export function validateLevelUpChoices(
  char: Character,
  newLevel: number,
  choices: LevelUpChoice[],
): string | null {
  const totalPicks = choices.reduce((sum, c) => {
    const def = getAdvancementDef(c.advancementId);
    return sum + (def?.pickCost ?? 1);
  }, 0);

  if (totalPicks !== 2) {
    return "You must spend exactly 2 advancement picks.";
  }

  const tier = getAdvancementTierForLevel(newLevel);
  let simulated = { ...char };

  for (const choice of choices) {
    const def = getAdvancementDef(choice.advancementId);
    if (!def) return `Unknown advancement: ${choice.advancementId}`;
    if (choice.tier > tier) return `${def.name} is not available at this tier.`;
    if (isAdvancementDisabled(simulated, choice.tier, choice.advancementId)) {
      return `${def.name} is no longer available.`;
    }
    if (!hasAvailableSlot(simulated, choice.tier, choice.advancementId)) {
      return `No remaining slots for ${def.name}.`;
    }

    if (choice.advancementId === "trait-increase") {
      const traits = choice.data?.traits;
      if (!traits || traits[0] === traits[1])
        return "Choose two different traits.";
      if (
        simulated.markedTraits.includes(traits[0]) ||
        simulated.markedTraits.includes(traits[1])
      ) {
        return "Chosen traits must be unmarked.";
      }
    }
    if (choice.advancementId === "experience-boost") {
      const indices = choice.data?.experienceIndices;
      if (!indices || indices[0] === indices[1])
        return "Choose two different experiences.";
      if (updatedExperienceCount(simulated) < 2)
        return "Need at least two experiences.";
    }
    if (choice.advancementId === "domain-card") {
      if (!choice.data?.domainCardId) return "Select a domain card.";
      const options = getDomainCardOptions(simulated, newLevel);
      if (!options.some((c) => c.id === choice.data!.domainCardId))
        return "Invalid domain card choice.";
    }
    if (choice.advancementId === "multiclass") {
      if (!choice.data?.multiclass) return "Complete multiclass selection.";
    }
    if (choice.advancementId === "subclass-upgrade") {
      const targets = getSubclassUpgradeTargets(simulated, newLevel);
      if (targets.length === 0)
        return "No subclass upgrade is available at this level.";
      const source =
        choice.data?.subclassUpgradeSource ??
        (targets.length === 1 ? targets[0].source : "primary");
      if (!targets.some((t) => t.source === source)) {
        return "That subclass cannot be upgraded now.";
      }
      const track = targets.find((t) => t.source === source);
      if (
        nextSubclassStage(track!.stage) === "mastery" &&
        hasMastery(simulated)
      ) {
        return "A character cannot have Mastery in more than one subclass.";
      }
    }

    simulated = applyChoice(simulated, choice);
  }

  return null;
}

function updatedExperienceCount(char: Character): number {
  return char.experienceEntries.filter((e) => e.name.trim()).length;
}

/**
 * Every level up grants one domain card at or below the new level (SRD step 4),
 * separate from the two advancement picks.
 */
export function applyLevelDomainCard(
  char: Character,
  newLevel: number,
  cardId: string | undefined,
): Character {
  const options = getDomainCardOptions(char, newLevel);
  if (options.length === 0) return char;
  if (!cardId) throw new Error("Choose your new domain card for this level.");
  if (!options.some((c) => c.id === cardId)) {
    throw new Error("That domain card is not available at this level.");
  }
  return applyDomainCard(char, cardId);
}

export function completeLevelUp(
  char: Character,
  choices: LevelUpChoice[],
  newExperienceName?: string,
  levelDomainCardId?: string,
): Character {
  const newLevel = char.pendingLevelUp?.targetLevel ?? char.level + 1;

  if (isMilestoneLevel(newLevel) && !newExperienceName?.trim()) {
    throw new Error("Name your new Experience before completing level up.");
  }

  const withLevelCard = applyLevelDomainCard(char, newLevel, levelDomainCardId);

  const error = validateLevelUpChoices(withLevelCard, newLevel, choices);
  if (error) throw new Error(error);

  let updated = { ...withLevelCard, level: newLevel };

  updated = applyMilestoneBenefits(updated, newLevel, newExperienceName);

  for (const choice of choices) {
    updated = applyChoice(updated, choice);
  }

  const armorStats = computeArmorStats(updated.armorId ?? "none", newLevel);
  updated = {
    ...updated,
    damageThresholds: {
      major: armorStats.damageThresholds.major + updated.thresholdBonus,
      severe: armorStats.damageThresholds.severe + updated.thresholdBonus,
    },
    armorSlots: armorSlotsWithExtra(
      armorStats.armorSlots.max,
      updated.armorSlots.marked,
      updated.extraArmorSlots ?? 0,
    ).armorSlots,
    armorScore: armorStats.armorScore,
    pendingLevelUp: undefined,
    updatedAt: Date.now(),
  };

  return updated;
}

export function getMilestoneSummary(level: number): string[] {
  const lines: string[] = [];
  if (!isMilestoneLevel(level)) return lines;
  lines.push("Gain a new Experience at +2");
  lines.push("Permanently increase Proficiency by 1");
  if (level === 5 || level === 8) {
    lines.push("Clear any marked traits");
  }
  lines.push("Choose two advancements from your tier or below");
  lines.push("Take a new domain card at your level or lower");
  return lines;
}

export function getUnmarkedTraits(char: Character): TraitId[] {
  const all: TraitId[] = [
    "agility",
    "strength",
    "finesse",
    "instinct",
    "presence",
    "knowledge",
  ];
  return all.filter((t) => !char.markedTraits.includes(t));
}

export { ADVANCEMENTS, MILESTONE_LEVELS };
