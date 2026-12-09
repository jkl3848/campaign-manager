import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  subscribeSession,
  updateSession,
  logDiceRoll,
  subscribeDiceLog,
  uploadBoardImage,
  deleteStorageObject,
  subscribeCampaign,
  updateCampaign,
  resolveCampaignFear,
  endSession,
  saveCharacter,
  saveNpc,
} from '../services/campaignService';
import { getPlayerSession } from '../lib/playerSession';
import { createDiceRoll } from '../lib/dice';
import { effectiveEvasion } from '../lib/crafter';
import {
  addCatalogToInventory,
  generateLootChart,
  type CatalogEntry,
} from '../lib/equipment';
import { clampFear, clampHope, partyHopeTotal, SESSION_FEAR_MAX } from '../lib/hopeFear';
import { isAdvancedNpc, npcFromSheet } from '../lib/advancedNpc';
import { isPlayable } from '../lib/rosterStatus';
import { sessionJoinedCharacterIds } from '../lib/sessionParty';
import { toggleSessionConditionMap, type PartyConditionMemberKind } from '../lib/sessionConditions';
import { useCampaignData } from '../hooks/useCampaignData';
import type {
  Session,
  DiceRoll,
  Combatant,
  Campaign,
  Character,
  Npc,
  SessionCondition,
  LootDrop,
} from '../types';
import { SessionCanvas } from '../components/session/SessionCanvas';
import { DmSessionPanel } from '../components/session/DmSessionPanel';
import { PartyPanel, type PartySelection } from '../components/session/PartyPanel';
import {
  LootChart,
  type LootChartFilters,
  type LootRecipient,
} from '../components/session/LootChart';
import { LootAlert } from '../components/session/LootAlert';
import { DiceRoller } from '../components/dice/DiceRoller';
import { DiceLog } from '../components/dice/DiceLog';
import { RollAlert } from '../components/dice/RollAlert';
import { CornerDialog } from '../components/ui/CornerDialog';
import { Popup } from '../components/ui/Popup';
import { Textarea } from '../components/ui/Textarea';
import { useLoreNotes } from '../hooks/useLoreNotes';
import { SessionLoreBrowser } from '../components/session/SessionLoreBrowser';

type ActivePopup = 'dice' | 'log' | 'notes' | 'lore' | 'loot' | null;

const DEFAULT_LOOT_FILTERS: LootChartFilters = {
  kinds: ['weapon', 'armor', 'item'],
  maxTier: 4,
};

export function LiveSessionPage() {
  const { campaignId, sessionId } = useParams<{ campaignId: string; sessionId: string }>();
  const { user } = useAuth();
  const playerSession = getPlayerSession();
  const [session, setSession] = useState<Session | null>(null);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [diceRolls, setDiceRolls] = useState<DiceRoll[]>([]);
  const [activePopup, setActivePopup] = useState<ActivePopup>(null);
  const [alertRoll, setAlertRoll] = useState<DiceRoll | null>(null);
  const seenRollIds = useRef(new Set<string>());
  const diceLogInitialized = useRef(false);
  const isDm = !!(user && campaign?.dmId === user.uid);
  const npcsForPlayer = !!(
    playerSession?.campaignId === campaignId && campaign && !isDm
  );
  const { characters, enemies, npcs, encounters } = useCampaignData(campaignId, { npcsForPlayer });
  const [partySelection, setPartySelection] = useState<PartySelection>(null);
  const [lootChart, setLootChart] = useState<CatalogEntry[]>([]);
  const [lootFilters, setLootFilters] = useState<LootChartFilters>(DEFAULT_LOOT_FILTERS);
  const [lootGiven, setLootGiven] = useState<Record<number, string>>({});
  const [lootRecipient, setLootRecipient] = useState<LootRecipient | null>(null);
  const [lootAssigningIndex, setLootAssigningIndex] = useState<number | null>(null);
  const [alertLoot, setAlertLoot] = useState<LootDrop | null>(null);
  const seenLootDropId = useRef<string | null>(null);
  const lootDropInitialized = useRef(false);
  const { notes: loreNotes } = useLoreNotes(campaignId, isDm);
  const selectedCharacter =
    partySelection?.kind === 'character'
      ? characters.find((c) => c.id === partySelection.id)
      : undefined;
  const selectedNpc =
    partySelection?.kind === 'npc'
      ? npcs.find((n) => n.id === partySelection.id)
      : undefined;
  const rollTarget: { name: string; characterId?: string; npcId?: string } | null =
    selectedCharacter
      ? { name: selectedCharacter.name, characterId: selectedCharacter.id }
      : selectedNpc && isAdvancedNpc(selectedNpc)
        ? { name: selectedNpc.name, npcId: selectedNpc.id }
        : null;
  const joinedIds = session
    ? sessionJoinedCharacterIds(session, characters)
    : new Set<string>();
  const partyHope = partyHopeTotal(characters.filter((c) => joinedIds.has(c.id)));
  const sessionActiveCharacter =
    playerSession?.activeCharacterId && playerSession.playerId
      ? characters.find(
          (c) => c.id === playerSession.activeCharacterId && c.playerId === playerSession.playerId,
        )
      : undefined;
  const diceRollerCharacter = isDm
    ? undefined
    : sessionActiveCharacter
      ?? (selectedCharacter && selectedCharacter.playerId === playerSession?.playerId
        ? selectedCharacter
        : characters.find(
            (c) => joinedIds.has(c.id) && c.playerId === playerSession?.playerId,
          )
          ?? characters.find((c) => c.playerId === playerSession?.playerId));
  const rollerName = isDm
    ? 'DM'
    : (diceRollerCharacter?.playerName || diceRollerCharacter?.name || 'Player');

  useEffect(() => {
    if (!campaignId) return;
    return subscribeCampaign(campaignId, setCampaign);
  }, [campaignId]);

  useEffect(() => {
    if (!campaignId || !sessionId) return;
    return subscribeSession(campaignId, sessionId, setSession);
  }, [campaignId, sessionId]);

  useEffect(() => {
    if (!campaignId || !sessionId) return;
    return subscribeDiceLog(campaignId, sessionId, setDiceRolls);
  }, [campaignId, sessionId]);

  const sessionLive = !!session?.active;
  const canEditBoard = sessionLive && (isDm || (!!playerSession && playerSession.campaignId === campaignId));
  // Live sessions use the campaign fear pool; archives show the session snapshot.
  const fearValue = clampFear(
    sessionLive && typeof campaign?.fear === 'number' ? campaign.fear : (session?.fear ?? 0),
  );

  // Seed campaign.fear once for older campaigns that never stored it.
  useEffect(() => {
    if (!campaignId || !campaign || !sessionLive) return;
    if (typeof campaign.fear === 'number') return;
    void resolveCampaignFear(campaignId, campaign);
  }, [campaignId, campaign, sessionLive]);

  // Keep the live session's fear snapshot in sync with the campaign pool.
  useEffect(() => {
    if (!campaignId || !sessionId || !session || !sessionLive) return;
    if (typeof campaign?.fear !== 'number') return;
    const next = clampFear(campaign.fear);
    if (session.fear === next) return;
    void updateSession(campaignId, sessionId, { fear: next });
  }, [campaignId, sessionId, session, sessionLive, campaign?.fear]);

  useEffect(() => {
    if (isDm || !playerSession || !session || !campaignId || !sessionId) return;
    if (!session.active) return;
    const char =
      sessionActiveCharacter
      ?? characters.find((c) => c.playerId === playerSession.playerId);
    if (!char || !isPlayable(char)) return;

    const current = session.joinedCharacterIds ?? [];
    if (current.includes(char.id)) return;

    const next =
      session.joinedCharacterIds !== undefined
        ? [...current, char.id]
        : [
            ...characters.filter((c) => c.inParty !== false).map((c) => c.id),
            char.id,
          ].filter((id, i, arr) => arr.indexOf(id) === i);

    void updateSession(campaignId, sessionId, { joinedCharacterIds: next });
  }, [
    isDm,
    playerSession,
    session,
    sessionActiveCharacter,
    characters,
    campaignId,
    sessionId,
  ]);

  const dismissAlert = useCallback(() => setAlertRoll(null), []);
  const dismissLootAlert = useCallback(() => setAlertLoot(null), []);

  useEffect(() => {
    if (diceRolls.length === 0) return;

    if (!diceLogInitialized.current) {
      diceRolls.forEach((r) => seenRollIds.current.add(r.id));
      diceLogInitialized.current = true;
      return;
    }

    const newest = diceRolls[0];
    if (seenRollIds.current.has(newest.id)) return;
    seenRollIds.current.add(newest.id);

    if (!newest.secret || isDm) {
      setAlertRoll(newest);
    }
  }, [diceRolls, isDm]);

  useEffect(() => {
    if (!session) return;
    const drop = session.lootDrop;
    if (!drop) {
      lootDropInitialized.current = true;
      return;
    }
    if (!lootDropInitialized.current) {
      seenLootDropId.current = drop.id;
      lootDropInitialized.current = true;
      return;
    }
    if (seenLootDropId.current === drop.id) return;
    seenLootDropId.current = drop.id;
    setAlertLoot(drop);
  }, [session]);

  const update = async (data: Partial<Session>) => {
    if (!campaignId || !sessionId || !session?.active) return;
    await updateSession(campaignId, sessionId, data);
  };

  const setFear = async (nextFear: number) => {
    if (!campaignId || !sessionId || !session?.active) return;
    const clamped = clampFear(nextFear);
    await updateCampaign(campaignId, { fear: clamped });
    await updateSession(campaignId, sessionId, { fear: clamped });
  };

  const handleEndSession = async () => {
    if (!campaignId || !sessionId || !isDm || !session?.active) return;
    if (!confirm('End this session? It will stay viewable as an archive.')) return;
    await endSession(campaignId, sessionId);
  };

  const handleRoll = async (roll: DiceRoll) => {
    if (!campaignId || !sessionId || !session?.active) return;
    await logDiceRoll(campaignId, sessionId, roll);

    if (roll.hopeGain === 'player' && roll.characterId) {
      const character = characters.find((c) => c.id === roll.characterId);
      if (character) {
        const nextHope = clampHope(character.hope + 1);
        if (nextHope !== character.hope) {
          await saveCharacter(campaignId, { ...character, hope: nextHope, updatedAt: Date.now() });
        }
      }
    } else if (roll.hopeGain === 'player' && roll.npcId) {
      const npc = npcs.find((n) => n.id === roll.npcId);
      if (npc && isAdvancedNpc(npc)) {
        const nextHope = clampHope(npc.sheet.hope + 1);
        if (nextHope !== npc.sheet.hope) {
          await saveNpc(
            campaignId,
            npcFromSheet({ ...npc.sheet, hope: nextHope }, npc),
          );
        }
      }
    } else if (roll.hopeGain === 'dm') {
      const nextFear = clampFear(fearValue + 1);
      if (nextFear !== fearValue) {
        await setFear(nextFear);
      }
    }
  };

  const handleTraitRoll = (traitName: string, modifier: number) => {
    if (!campaignId || !sessionId || !rollTarget) return;
    handleRoll(
      createDiceRoll({
        campaignId,
        sessionId,
        rollerName: `${rollerName} · ${rollTarget.name}`,
        modifier,
        label: traitName,
        characterId: rollTarget.characterId,
        npcId: rollTarget.npcId,
      }),
    );
  };

  const handleWeaponAttack = (label: string, modifier: number) => {
    if (!campaignId || !sessionId || !rollTarget) return;
    handleRoll(
      createDiceRoll({
        campaignId,
        sessionId,
        rollerName: `${rollerName} · ${rollTarget.name}`,
        modifier,
        label,
        characterId: rollTarget.characterId,
        npcId: rollTarget.npcId,
      }),
    );
  };

  const handleWeaponDamage = (
    label: string,
    count: number,
    sides: number,
    modifier: number,
  ) => {
    if (!campaignId || !sessionId || !rollTarget) return;
    handleRoll(
      createDiceRoll({
        campaignId,
        sessionId,
        rollerName: `${rollerName} · ${rollTarget.name}`,
        count,
        sides,
        modifier,
        label,
        characterId: rollTarget.characterId,
        npcId: rollTarget.npcId,
      }),
    );
  };

  const handleEnemyAttackRoll = (label: string, modifier: number) => {
    if (!campaignId || !sessionId) return;
    handleRoll(
      createDiceRoll({
        campaignId,
        sessionId,
        rollerName: 'DM',
        count: 1,
        sides: 20,
        modifier,
        label,
        secret: true,
        isDm: true,
      }),
    );
  };

  const handleEnemyDamageRoll = (
    label: string,
    count: number,
    sides: number,
    modifier: number,
  ) => {
    if (!campaignId || !sessionId) return;
    handleRoll(
      createDiceRoll({
        campaignId,
        sessionId,
        rollerName: 'DM',
        count,
        sides,
        modifier,
        label,
        secret: true,
        isDm: true,
      }),
    );
  };

  const handleJoinSessionCharacter = async (character: Character) => {
    if (!session?.active || !isPlayable(character)) return;
    const current = session.joinedCharacterIds ?? [];
    if (current.includes(character.id)) return;
    const base =
      session.joinedCharacterIds !== undefined
        ? current
        : characters.filter((c) => c.inParty !== false).map((c) => c.id);
    await update({ joinedCharacterIds: [...base, character.id] });
  };

  const handleLeaveSessionCharacter = async (character: Character) => {
    if (!session?.active) return;
    const joined = sessionJoinedCharacterIds(session, characters);
    joined.delete(character.id);
    await update({ joinedCharacterIds: [...joined] });
    if (partySelection?.kind === 'character' && partySelection.id === character.id) {
      setPartySelection(null);
    }
  };

  const handleToggleNpcParty = async (npc: Npc, inParty: boolean) => {
    if (!campaignId) return;
    await saveNpc(campaignId, { ...npc, inParty, updatedAt: Date.now() });
    if (!inParty && partySelection?.kind === 'npc' && partySelection.id === npc.id) {
      setPartySelection(null);
    }
  };

  const handleTogglePartyCondition = async (
    kind: PartyConditionMemberKind,
    memberId: string,
    condition: SessionCondition,
  ) => {
    if (!session?.active || !isDm) return;
    const partyConditions = toggleSessionConditionMap(session, kind, memberId, condition);
    await update({ partyConditions });
  };

  const handleGenerateLootChart = () => {
    setLootChart(generateLootChart(lootFilters));
    setLootGiven({});
  };

  const handleAssignLoot = async (
    index: number,
    entry: CatalogEntry,
    recipient: LootRecipient,
  ) => {
    if (!campaignId || !sessionId || !session?.active) return;
    setLootAssigningIndex(index);
    try {
      if (recipient.kind === 'character') {
        const character = characters.find((c) => c.id === recipient.id);
        if (!character) return;
        await saveCharacter(campaignId, {
          ...character,
          inventory: addCatalogToInventory(character.inventory, entry),
          updatedAt: Date.now(),
        });
      } else {
        const npc = npcs.find((n) => n.id === recipient.id);
        if (!npc || !isAdvancedNpc(npc)) return;
        await saveNpc(
          campaignId,
          npcFromSheet(
            {
              ...npc.sheet,
              inventory: addCatalogToInventory(npc.sheet.inventory, entry),
              updatedAt: Date.now(),
            },
            npc,
          ),
        );
      }

      const drop: LootDrop = {
        id: crypto.randomUUID(),
        itemName: entry.name,
        kind: entry.kind,
        recipientName: recipient.name,
        timestamp: Date.now(),
      };
      await update({ lootDrop: drop });
      setLootGiven((prev) => ({ ...prev, [index]: recipient.name }));
    } finally {
      setLootAssigningIndex(null);
    }
  };

  const startCombat = async (encounterId?: string) => {
    if (!session?.active) return;
    const encounter = encounters.find((e) => e.id === encounterId);
    const combatants: Combatant[] = [];

    characters.forEach((c) => {
      combatants.push({
        id: `char-${c.id}`,
        name: c.name,
        type: 'character',
        refId: c.id,
        hp: { ...c.hp },
        stress: { ...c.stress },
        evasion: effectiveEvasion(c, characters),
        conditions: [],
      });
    });

    if (encounter) {
      for (const encEnemy of encounter.enemies) {
        const enemy = enemies.find((e) => e.id === encEnemy.enemyId);
        if (!enemy) continue;
        for (let i = 0; i < encEnemy.count; i++) {
          combatants.push({
            id: `enemy-${enemy.id}-${i}`,
            name: encEnemy.count > 1 ? `${enemy.name} ${i + 1}` : enemy.name,
            type: 'enemy',
            refId: enemy.id,
            hp: { current: enemy.hp.max, max: enemy.hp.max },
            stress: { current: 0, max: enemy.stress.max },
            evasion: enemy.difficulty,
            conditions: [],
          });
        }
      }
    }

    await update({ combatActive: true, combatants, round: 1 });
  };

  const endCombat = () => {
    if (!session?.active) return;
    void update({ combatActive: false, combatants: [], round: 0 });
  };

  const adjustCombatant = (id: string, field: 'hp' | 'stress', delta: number) => {
    if (!session?.active) return;
    // Player characters are tracked on their own sheet, not on a combat copy, so
    // level-ups and sheet edits stay in sync with the DM panel.
    const target = session.combatants.find((c) => c.id === id);
    if (target?.type === 'character') {
      const character = characters.find((c) => c.id === target.refId);
      if (!character || !campaignId) return;
      const resource = character[field];
      void saveCharacter(campaignId, {
        ...character,
        [field]: {
          ...resource,
          current: Math.max(0, Math.min(resource.max, resource.current + delta)),
        },
        updatedAt: Date.now(),
      });
      return;
    }
    const combatants = session.combatants.map((c) => {
      if (c.id !== id) return c;
      const resource = c[field];
      return {
        ...c,
        [field]: {
          ...resource,
          current: Math.max(0, Math.min(resource.max, resource.current + delta)),
        },
      };
    });
    update({ combatants });
  };

  if (!session) {
    return (
      <div className="flex h-[calc(100vh-57px)] items-center justify-center">
        <p className="text-slate-400">Loading session...</p>
      </div>
    );
  }

  const dmPanelWidth = isDm && sessionLive ? '18rem' : '0px';

  return (
    <div
      className="relative h-[calc(100vh-57px)] overflow-hidden"
      style={{ '--dm-panel-width': dmPanelWidth } as React.CSSProperties}
    >
      <SessionCanvas
        elements={session.canvasElements}
        onElementsChange={(elements) => update({ canvasElements: elements })}
        onImageUpload={
          canEditBoard
            ? (file) => uploadBoardImage(campaignId!, sessionId!, file)
            : undefined
        }
        onImageDelete={
          canEditBoard
            ? async (storagePath) => {
                try {
                  await deleteStorageObject(storagePath);
                } catch {
                  // Best-effort cleanup; element is already removed from the session.
                }
              }
            : undefined
        }
        viewportKey={`${campaignId}-${sessionId}`}
        readOnly={!canEditBoard}
        fullscreen
      />

      {/* Top center overlay — session title & hope/fear */}
      <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2">
        <div className="pointer-events-auto flex flex-col items-center gap-1">
          {!sessionLive && (
            <div className="rounded-lg border border-slate-600/70 bg-slate-900/90 px-3 py-1 text-xs font-medium text-slate-300 backdrop-blur-md">
              Archived session — view only
            </div>
          )}
          <div className="flex items-center gap-3 rounded-xl border border-slate-700/60 bg-slate-950/85 px-4 py-2 backdrop-blur-md">
            <h1 className="font-serif text-sm font-bold text-amber-100">{session.name}</h1>
            <div className="h-4 w-px bg-slate-700" />
            <HopeFearTracker
              label="Hope"
              value={partyHope}
              color="sky"
            />
            <HopeFearTracker
              label="Fear"
              value={fearValue}
              max={SESSION_FEAR_MAX}
              color="purple"
              onAdjust={
                isDm && sessionLive
                  ? (d) => {
                      void setFear(fearValue + d);
                    }
                  : undefined
              }
            />
            {isDm && sessionLive && (
              <>
                <div className="h-4 w-px bg-slate-700" />
                <button
                  type="button"
                  onClick={() => void handleEndSession()}
                  className="text-xs text-slate-400 hover:text-amber-200"
                >
                  End session
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* DM left panel */}
      {isDm && sessionLive && (
        <DmSessionPanel
          characters={characters}
          partyCount={joinedIds.size}
          onGainFear={(amount) => {
            void setFear(fearValue + amount);
          }}
          enemies={enemies}
          npcs={npcs}
          encounters={encounters}
          session={session}
          onStartCombat={startCombat}
          onEndCombat={endCombat}
          onNextRound={() => update({ round: session.round + 1 })}
          onAdjustCombatant={adjustCombatant}
          onSelectEnemy={(enemyId, combatantId) =>
            setPartySelection({ kind: 'enemy', id: enemyId, combatantId })
          }
        />
      )}

      {/* Party panel — right side */}
      <PartyPanel
        session={session}
        characters={characters}
        npcs={npcs}
        enemies={enemies}
        combatants={session.combatants}
        isDm={!!isDm && sessionLive}
        playerId={playerSession?.playerId}
        selection={partySelection}
        onSelect={setPartySelection}
        onJoinCharacter={sessionLive ? handleJoinSessionCharacter : undefined}
        onLeaveCharacter={sessionLive ? handleLeaveSessionCharacter : undefined}
        onToggleNpcParty={sessionLive ? handleToggleNpcParty : undefined}
        onSaveCharacter={sessionLive ? (c) => saveCharacter(campaignId!, c) : undefined}
        onSaveNpc={sessionLive ? (n) => saveNpc(campaignId!, n) : undefined}
        onAdjustCombatant={sessionLive ? adjustCombatant : undefined}
        onTraitRoll={sessionLive ? handleTraitRoll : undefined}
        onWeaponAttack={sessionLive ? handleWeaponAttack : undefined}
        onWeaponDamage={sessionLive ? handleWeaponDamage : undefined}
        onEnemyAttackRoll={sessionLive ? handleEnemyAttackRoll : undefined}
        onEnemyDamageRoll={sessionLive ? handleEnemyDamageRoll : undefined}
        onTogglePartyCondition={isDm && sessionLive ? handleTogglePartyCondition : undefined}
      />

      {/* Floating action buttons */}
      <div
        className="absolute bottom-4 z-30 flex flex-col gap-2"
        style={{ left: isDm && sessionLive ? 'calc(18rem + 12px)' : '12px' }}
      >
        {sessionLive && (
          <ToolbarButton
            label="Roll Dice"
            icon="⚀"
            active={activePopup === 'dice'}
            onClick={() => setActivePopup(activePopup === 'dice' ? null : 'dice')}
          />
        )}
        <ToolbarButton
          label="Roll Log"
          icon="☰"
          active={activePopup === 'log'}
          onClick={() => setActivePopup(activePopup === 'log' ? null : 'log')}
          badge={diceRolls.length > 0 ? diceRolls.length : undefined}
        />
        <ToolbarButton
          label="Lore Wiki"
          icon="◈"
          active={activePopup === 'lore'}
          onClick={() => setActivePopup(activePopup === 'lore' ? null : 'lore')}
        />
        {isDm && sessionLive && (
          <ToolbarButton
            label="Loot Chart"
            icon="✧"
            active={activePopup === 'loot'}
            onClick={() => setActivePopup(activePopup === 'loot' ? null : 'loot')}
          />
        )}
        {isDm && (
          <ToolbarButton
            label="Session Notes"
            icon="✎"
            active={activePopup === 'notes'}
            onClick={() => setActivePopup(activePopup === 'notes' ? null : 'notes')}
          />
        )}
      </div>

      {/* Session-wide roll alert */}
      <RollAlert roll={alertRoll} onDismiss={dismissAlert} />
      <LootAlert drop={alertLoot} onDismiss={dismissLootAlert} />

      {/* Corner dice roller — no backdrop */}
      <CornerDialog
        open={sessionLive && activePopup === 'dice'}
        onClose={() => setActivePopup(null)}
        title="Dice Roller"
        style={{
          left: isDm && sessionLive ? 'calc(18rem + 12px)' : '12px',
          bottom: 'calc(2.5rem + 3.5rem)',
        }}
      >
        <DiceRoller
          rollerName={
            diceRollerCharacter ? `${rollerName} · ${diceRollerCharacter.name}` : rollerName
          }
          campaignId={campaignId!}
          sessionId={sessionId!}
          onRoll={handleRoll}
          isDm={!!isDm}
          characterId={diceRollerCharacter?.id}
        />
      </CornerDialog>

      <Popup open={activePopup === 'log'} onClose={() => setActivePopup(null)} title="Roll Log" size="lg">
        <DiceLog rolls={diceRolls} isDm={!!isDm} />
      </Popup>

      <Popup open={activePopup === 'lore'} onClose={() => setActivePopup(null)} title="Lore Wiki" size="xl">
        <SessionLoreBrowser notes={loreNotes} isDm={isDm} />
      </Popup>

      {isDm && (
        <Popup open={activePopup === 'loot'} onClose={() => setActivePopup(null)} title="Loot Chart" size="xl">
          <LootChart
            session={session}
            characters={characters}
            npcs={npcs}
            entries={lootChart}
            filters={lootFilters}
            given={lootGiven}
            recipient={lootRecipient}
            assigningIndex={lootAssigningIndex}
            onFiltersChange={setLootFilters}
            onGenerate={handleGenerateLootChart}
            onRecipientChange={setLootRecipient}
            onAssign={handleAssignLoot}
          />
        </Popup>
      )}

      {isDm && (
        <Popup open={activePopup === 'notes'} onClose={() => setActivePopup(null)} title="Session Notes" size="lg">
          <Textarea
            value={session.notes}
            onChange={(e) => {
              if (!sessionLive) return;
              void update({ notes: e.target.value });
            }}
            readOnly={!sessionLive}
            placeholder="Session notes..."
            className="min-h-48"
          />
        </Popup>
      )}
    </div>
  );
}

function ToolbarButton({
  label,
  icon,
  active,
  onClick,
  badge,
}: {
  label: string;
  icon: string;
  active?: boolean;
  onClick: () => void;
  badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={`relative flex h-10 w-10 items-center justify-center rounded-lg border text-lg transition-all ${
        active
          ? 'border-amber-500/60 bg-amber-900/40 text-amber-200 shadow-lg shadow-amber-900/30'
          : 'border-slate-700/60 bg-slate-950/85 text-slate-300 backdrop-blur-md hover:border-slate-500 hover:text-amber-200'
      }`}
    >
      {icon}
      {badge !== undefined && (
        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-600 text-[10px] font-bold text-white">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  );
}

function HopeFearTracker({
  label,
  value,
  max,
  color,
  onAdjust,
}: {
  label: string;
  value: number;
  max?: number;
  color: 'sky' | 'purple';
  onAdjust?: (delta: number) => void;
}) {
  const colors = { sky: 'text-sky-400', purple: 'text-purple-400' };
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-slate-400">{label}</span>
      {onAdjust && (
        <button
          onClick={() => onAdjust(-1)}
          disabled={value <= 0}
          className="text-slate-400 hover:text-slate-300 text-xs disabled:opacity-30 disabled:hover:text-slate-400"
        >
          −
        </button>
      )}
      <span className={`text-lg font-bold ${colors[color]}`}>
        {max != null ? `${value}/${max}` : value}
      </span>
      {onAdjust && (
        <button
          onClick={() => onAdjust(1)}
          disabled={max != null && value >= max}
          className="text-slate-400 hover:text-slate-300 text-xs disabled:opacity-30 disabled:hover:text-slate-400"
        >
          +
        </button>
      )}
    </div>
  );
}
