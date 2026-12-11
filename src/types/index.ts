export type TraitId = 'agility' | 'strength' | 'finesse' | 'instinct' | 'presence' | 'knowledge';

/** Game tier: 1 = level 1, 2 = levels 2–4, 3 = levels 5–7, 4 = levels 8–10. Also used for adversaries and equipment. */
export type Tier = 1 | 2 | 3 | 4;

/**
 * Index of a level-up advancement block (1 = game Tier 2, 2 = Tier 3, 3 = Tier 4).
 * Kept as 1–3 because saved characters key their marked slots this way ("1:hp-slot").
 */
export type AdvancementTier = 1 | 2 | 3;

export type SubclassStage = 'foundation' | 'specialization' | 'mastery';

export interface ExperienceEntry {
  name: string;
  bonus: number;
}

export type InstrumentTarget = 'experience' | 'evasion' | 'trait';

/** Artificer Crafter Dedicated Instrument. Bonuses resolve from the Crafter's stage. */
export interface CrafterInstrument {
  id: string;
  name: string;
  /** Character id of the owner (Crafter or a party member). */
  ownerId: string;
  target: InstrumentTarget;
  experienceName?: string;
  traitId?: TraitId;
}

export interface MulticlassInfo {
  classId: string;
  domainId: string;
  subclassId: string;
  subclassStage?: SubclassStage;
}

export interface LevelUpChoiceData {
  traits?: [TraitId, TraitId];
  experienceIndices?: [number, number];
  domainCardId?: string;
  hpAmount?: number;
  stressAmount?: number;
  multiclass?: MulticlassInfo;
  subclassUpgradeSource?: 'primary' | 'multiclass';
}

export interface LevelUpChoice {
  advancementId: string;
  tier: AdvancementTier;
  data?: LevelUpChoiceData;
}

export interface PendingLevelUp {
  targetLevel: number;
  initiatedAt: number;
}

export interface Traits {
  agility: number;
  strength: number;
  finesse: number;
  instinct: number;
  presence: number;
  knowledge: number;
}

export interface Ability {
  id?: string;
  name: string;
  description: string;
  cost?: string;
}

export interface DomainCard {
  id: string;
  domainId: string;
  level: number;
  name: string;
  description: string;
  type?: string;
  recallCost?: number;
}

/** Artificer Crafter Master Technology project that replicates a domain card. */
export interface CrafterTechnology {
  card: DomainCard;
  /** Remaining countdown ticks; 0 means ready to use. */
  countdown: number;
}

export interface Attack {
  name: string;
  range: string;
  damage: string;
  trait: TraitId;
}

/** Structured weapon damage: count × d{dice} ± modifier. */
export interface WeaponDamage {
  dice: number;
  count: number;
  modifier: number;
}

export type EquipmentKind = 'weapon' | 'armor' | 'item';

/** Snapshot of an equipped weapon (copied from equipment.json on equip). */
export interface EquippedWeapon {
  equipmentId: string;
  name: string;
  damage: WeaponDamage;
  trait: TraitId;
  physical: boolean;
  twoHanded: boolean;
  secondary: boolean;
  feature?: string;
  range?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  description?: string;
  quantity: number;
  /** Catalog id from equipment.json when added from the catalog. */
  equipmentId?: string;
  kind?: EquipmentKind;
}

/** Gold carried on the character. Ten of a lower unit roll into one of the next. */
export interface Wealth {
  coins: number;
  handfuls: number;
  bags: number;
  chests: number;
}

export type RosterStatus = 'active' | 'deceased' | 'retired';

export interface Character {
  id: string;
  campaignId: string;
  playerId: string;
  playerName: string;
  name: string;
  imageUrl?: string;
  ancestryId: string;
  communityId: string;
  classId: string;
  subclassId: string;
  transformationId?: string;
  traits: Traits;
  level: number;
  hp: { current: number; max: number };
  stress: { current: number; max: number };
  hope: number;
  evasion: number;
  armorId?: string;
  armorScore: number;
  armorName?: string;
  armorSlots: { marked: number; max: number };
  /** Bonus armor slots beyond the worn armor. Kept when armor changes. */
  extraArmorSlots?: number;
  damageThresholds: { major: number; severe: number };
  primaryWeapon?: EquippedWeapon;
  secondaryWeapon?: EquippedWeapon;
  /** @deprecated Prefer primaryWeapon */
  weaponName?: string;
  /** @deprecated Prefer primaryWeapon.damage */
  weaponDamage?: WeaponDamage;
  /** @deprecated Prefer primaryWeapon.trait */
  weaponTrait?: TraitId;
  /** @deprecated Prefer primaryWeapon.physical */
  weaponPhysical?: boolean;
  /** @deprecated Prefer primaryWeapon.twoHanded */
  weaponTwoHanded?: boolean;
  /** @deprecated Prefer primaryWeapon.secondary */
  weaponSecondary?: boolean;
  /** @deprecated Prefer primaryWeapon.feature */
  weaponFeature?: string;
  hopeFeature?: string;
  abilities: Ability[];
  feats: Ability[];
  domainCards: DomainCard[];
  /** @deprecated Use experienceEntries */
  experiences?: string[];
  experienceEntries: ExperienceEntry[];
  proficiency: number;
  /** Extra damage threshold bonus from advancements */
  thresholdBonus: number;
  markedTraits: TraitId[];
  /** Marked advancement slots keyed as "tier:advancementId" */
  advancementSlots: Record<string, number>;
  disabledAdvancements: string[];
  subclassStage: SubclassStage;
  multiclass?: MulticlassInfo;
  pendingLevelUp?: PendingLevelUp;
  inventory: InventoryItem[];
  /** Gold on the character. 10 coins = 1 handful, 10 handfuls = 1 bag, 10 bags = 1 chest. */
  wealth: Wealth;
  /** When true, appears in the live-session party panel. Defaults to true. */
  inParty: boolean;
  /** Deceased/retired characters stay viewable but cannot join sessions or be picked. */
  status?: RosterStatus;
  /** Active Dedicated Instruments (Artificer Crafter). */
  instruments?: CrafterInstrument[];
  /** Active Master Crafter Technology project, if any. */
  technology?: CrafterTechnology;
  description?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type EnemyType =
  | 'minion'
  | 'social'
  | 'support'
  | 'horde'
  | 'ranged'
  | 'skulk'
  | 'standard'
  | 'leader'
  | 'bruiser'
  | 'solo';

export type DamageType = 'physical' | 'draft';

export type AttackRange = 'Melee' | 'Very Close' | 'Close' | 'Far' | 'Very Far';

export type FeatureType = 'action' | 'passive' | 'reaction';

export interface EnemyAttack {
  id: string;
  name: string;
  range: AttackRange;
  /** To-hit modifier. */
  attackBonus: number;
  damage: WeaponDamage;
  damageType: DamageType;
}

export interface EnemyFeature {
  id: string;
  name: string;
  type: FeatureType;
  description: string;
}

export interface Enemy {
  id: string;
  campaignId: string;
  name: string;
  imageUrl?: string;
  tier: Tier;
  type: EnemyType;
  /** Added to (or subtracted from) the type's base Battle Point value. */
  pointsOverride: number;
  description?: string;
  tactics?: string;
  difficulty: number;
  damageThresholds: { major: number; severe: number };
  hp: { current: number; max: number };
  stress: { current: number; max: number };
  attacks: EnemyAttack[];
  features: EnemyFeature[];
  experiences: ExperienceEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface Npc {
  id: string;
  campaignId: string;
  name: string;
  imageUrl?: string;
  description?: string;
  hp: { current: number; max: number };
  stress: { current: number; max: number };
  evasion: number;
  traits: Partial<Traits>;
  abilities: Ability[];
  inParty: boolean;
  /** When true, players can browse this NPC in the campaign codex. */
  playerVisible: boolean;
  status?: RosterStatus;
  notes?: string;
  /**
   * Full character sheet for advanced NPCs created via the character creator.
   * When present, the NPC uses CharacterSheet and level-up like a PC, but
   * party membership still lives on this Npc document.
   */
  sheet?: Character;
  createdAt: number;
  updatedAt: number;
}

export interface EncounterEnemy {
  enemyId: string;
  name: string;
  count: number;
}

export interface Encounter {
  id: string;
  campaignId: string;
  name: string;
  description?: string;
  enemies: EncounterEnemy[];
  createdAt: number;
  updatedAt: number;
}

export interface LoreNote {
  id: string;
  campaignId: string;
  title: string;
  subject: string;
  body: string;
  playerVisible: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Combatant {
  id: string;
  name: string;
  type: 'character' | 'enemy' | 'npc';
  refId: string;
  hp: { current: number; max: number };
  stress: { current: number; max: number };
  evasion: number;
  conditions: string[];
  initiative?: number;
}

export interface CanvasElement {
  id: string;
  type: 'path' | 'text' | 'image' | 'shape';
  data: Record<string, unknown>;
}

/** Session-scoped status on party members (characters or NPCs). */
export type SessionCondition = 'hidden' | 'restrained' | 'vulnerable' | 'poisoned';

/** Announcement when the DM assigns loot from a session loot chart. */
export interface LootDrop {
  id: string;
  itemName: string;
  kind: EquipmentKind;
  recipientName: string;
  timestamp: number;
}

export interface Session {
  id: string;
  campaignId: string;
  name: string;
  active: boolean;
  /** Set when the DM ends/archives the session. */
  endedAt?: number;
  combatActive: boolean;
  combatants: Combatant[];
  currentTurn?: string;
  round: number;
  hope: number;
  /** Snapshot of fear while live; mirrors campaign.fear. Kept after archive for history. */
  fear: number;
  canvasElements: CanvasElement[];
  notes: string;
  /** Player characters who have joined this live session (shown in the main party). */
  joinedCharacterIds?: string[];
  /** Keys: `character:{id}` or `npc:{id}` → active conditions for that party member. */
  partyConditions?: Record<string, SessionCondition[]>;
  /** Latest loot assignment announcement (DM loot chart). */
  lootDrop?: LootDrop;
  createdAt: number;
  updatedAt: number;
}

export interface DiceRoll {
  id: string;
  campaignId: string;
  sessionId: string;
  rollerName: string;
  /** Character who made this roll, when Hope/Fear should apply to them. */
  characterId?: string;
  /** Advanced NPC who made this roll, when Hope should apply to their sheet. */
  npcId?: string;
  /** Duality (2d12) hope die. Unused for standard NdS rolls. */
  white: number;
  /** Duality (2d12) fear die. Unused for standard NdS rolls. */
  black: number;
  /** Individual faces for standard NdS rolls (absent on duality rolls). */
  results?: number[];
  /** Die size for standard rolls (4/6/8/10/12/20). */
  sides?: number;
  /** Number of dice for standard rolls. */
  count?: number;
  modifier: number;
  total: number;
  isCrit: boolean;
  hopeGain: 'player' | 'dm' | 'none';
  label?: string;
  secret?: boolean;
  /** Advantage or disadvantage applied to this roll. */
  advantage?: RollAdvantage;
  /** Duality rolls: the d6 added (advantage) or subtracted (disadvantage). */
  advantageDie?: number;
  /** Single-die rolls: the face that was rolled and dropped. */
  droppedResult?: number;
  timestamp: number;
}

export type RollAdvantage = 'advantage' | 'disadvantage';

export interface Campaign {
  id: string;
  name: string;
  description?: string;
  dmId: string;
  inviteCode: string;
  /** Persistent GM fear pool (0–12). Carries across sessions. */
  fear?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PlayerSession {
  playerId: string;
  campaignId: string;
  /** Character this browser is currently playing in the campaign. */
  activeCharacterId?: string;
}
