import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  Database, Zap, Shield, Crosshair, Activity, 
  Settings, Trophy, Cpu, Search, RotateCcw, Info,
  BarChart3, Layers, Filter, Play, Crown, ChevronDown,
  X, Check, Flame, List, TrendingUp, AlertTriangle, BookOpen, Swords
} from 'lucide-react';

// --- Types ---

type ItemType = 'Status' | 'Prizefighters' | 'CD';

interface EffectRow {
  effect_name: string;
  amount: string;
  unit: string;
  target: string;
  chance_pct: string;
  condition_type: string;
  raw: string;
}

interface Item {
  id: string; 
  name: string;
  type: ItemType;
  tier: string; 
  stats: Record<string, number>; // Raw stats
  n_stats: Record<string, number>; // Normalized stats (0.0 - 1.0)
  tags: string[];
  condition_type?: string; // For CDs (Always, Battle Start, etc)
  ep_value: number;
  owned: boolean;
  detailed_effects: EffectRow[];
  source_row?: any;
}

interface Loadout {
  status: Item | null;
  prizefighters: [Item | null, Item | null];
  cds: [Item | null, Item | null, Item | null];
}

type ScenarioName = 'Ultimate' | 'Iron Wall' | 'Burst' | 'Endurance' | 'Control' | 'Anti-buff' | 'Balanced';

interface ScenarioConfig {
  name: string;
  w_dps: number;
  w_dpd: number;
  w_crit: number;
  w_procs: number;
  w_drive_eff: number;
  w_hp: number;
  w_drive: number;
  w_drive_rec: number;
  tag_w: Record<string, number>;
}

interface OptimizerResult {
  loadout: Loadout;
  ep: number;
  power: number;
  breakdown: string[];
  analysis?: {
      strategy: string;
      pros: string[];
      cons: string[];
  }
}

// --- Constants & Config ---

const POWER_SCALE = 100; // Scale factor to make Power Score look like "thousands" (e.g. 24.5 -> 2450)

// Explicit CD Definitions to ensure tags and logic are correct
const CD_DB: Record<string, {tags: string[], condition: string, ep: number}> = {
    "CD-S001": { tags: ["precision"], condition: "BattleStart", ep: 563 },
    "CD-S002": { tags: ["precision"], condition: "Always", ep: 666 },
    "CD-S003": { tags: ["heal", "precision"], condition: "EverySeconds", ep: 706 },
    "CD-S004": { tags: ["energy", "precision"], condition: "Always", ep: 653 },
    "CD-S005": { tags: ["precision", "weakness"], condition: "BattleStart", ep: 657 },
    "CD-S006": { tags: ["precision"], condition: "HPBelowPct", ep: 583 },
    "CD-S007": { tags: ["heal"], condition: "HPBelowPct", ep: 537 },
    "CD-S008": { tags: ["reflect"], condition: "HPBelowPct", ep: 630 },
    "CD-S009": { tags: ["lifesteal"], condition: "HPBelowPct", ep: 630 },
    "CD-S010": { tags: [], condition: "HPBelowPct", ep: 778 },
    "CD-S011": { tags: ["energy"], condition: "BattleStart", ep: 772 },
    "CD-S012": { tags: ["energy"], condition: "PrecisionAtLeast", ep: 630 },
    "CD-S013": { tags: ["energy"], condition: "Always", ep: 454 },
    "CD-S014": { tags: ["energy", "weakness"], condition: "Always", ep: 690 },
    "CD-S015": { tags: ["energy", "weakness"], condition: "BattleStart", ep: 677 },
    "CD-S016": { tags: ["weakness"], condition: "Always", ep: 600 },
    "CD-S017": { tags: ["heal", "lifesteal"], condition: "Always", ep: 700 },
    "CD-S018": { tags: ["heal"], condition: "BattleStart", ep: 632 },
    "CD-S019": { tags: ["heal", "weakness"], condition: "BattleStart", ep: 490 },
    "CD-S020": { tags: ["corrosion"], condition: "BattleStart", ep: 537 },
    "CD-S021": { tags: ["corrosion"], condition: "EverySeconds", ep: 644 },
    "CD-S022": { tags: ["corrosion"], condition: "OnCrit", ep: 600 },
    "CD-S023": { tags: ["energy", "reflect"], condition: "EverySeconds", ep: 800 },
    "CD-S024": { tags: ["reflect"], condition: "EverySeconds", ep: 648 },
    "CD-S025": { tags: ["reflect", "slow"], condition: "BattleStart", ep: 599 },
    "CD-S026": { tags: ["randomdebuff"], condition: "EverySeconds", ep: 600 },
    "CD-S027": { tags: ["randomdebuff"], condition: "EverySeconds", ep: 598 },
    "CD-S028": { tags: ["energy"], condition: "EverySeconds", ep: 634 },
    "CD-S029": { tags: ["overload", "randompositive"], condition: "NegativeEffectsAtLeast", ep: 568 },
    "CD-S030": { tags: ["overload", "randompositive"], condition: "EverySeconds", ep: 681 },
    "CD-S031": { tags: ["heal", "weakness"], condition: "EverySeconds", ep: 780 },
    "CD-S032": { tags: ["energy"], condition: "EnergyBelowPct", ep: 583 },
    "CD-S033": { tags: ["energy"], condition: "EnergyBelowPct", ep: 661 },
    "CD-S034": { tags: ["overload"], condition: "EverySeconds", ep: 618 },
    "CD-S035": { tags: ["overload"], condition: "PositiveEffectsAtLeast", ep: 600 },
};

const STATUS_LOOKUP_CSV = `item,tier,T_value
Status-A001,A,2954
Status-A002,A,2864
Status-A003,A,2933
Status-A004,A,2781
Status-A005,A,2932
Status-A006,A,2885
Status-A007,A,2932
Status-A008,A,2902
Status-A009,A,2933
Status-A010,A,3003
Status-B001,B,2355
Status-B002,B,2275
Status-B003,B,2346
Status-B004,B,2229
Status-B005,B,2334
Status-B006,B,2310
Status-B007,B,2334
Status-B008,B,2334
Status-B009,B,2360
Status-B010,B,2323
Status-S001,S,3720
Status-S002,S,3666
Status-S003,S,3753
Status-S004,S,3666
Status-S005,S,3704
Status-S006,S,3658
Status-S007,S,3712
Status-S008,S,3685
Status-S009,S,3791
Status-S010,S,3838`;

const PF_LOOKUP_CSV = `item,tier,points_rel
Prizefighters-A001,A,458
Prizefighters-A002,A,500
Prizefighters-A003,A,539
Prizefighters-A004,A,417
Prizefighters-A005,A,467
Prizefighters-A006,A,543
Prizefighters-A007,A,500
Prizefighters-A008,A,522
Prizefighters-A009,A,500
Prizefighters-A010,A,543
Prizefighters-A011,A,494
Prizefighters-A012,A,535
Prizefighters-A013,A,546
Prizefighters-A014,A,510
Prizefighters-A015,A,566
Prizefighters-B001,B,0
Prizefighters-B002,B,-131
Prizefighters-B003,B,-96
Prizefighters-B004,B,-117
Prizefighters-B005,B,-55
Prizefighters-B006,B,-178
Prizefighters-B007,B,-192
Prizefighters-B008,B,-101
Prizefighters-B009,B,-111
Prizefighters-B010,B,-70
Prizefighters-B011,B,-126
Prizefighters-B012,B,-135
Prizefighters-B013,B,-124
Prizefighters-B014,B,-58
Prizefighters-B015,B,-120
Prizefighters-S001,S,1094
Prizefighters-S002,S,989
Prizefighters-S003,S,1048
Prizefighters-S004,S,986
Prizefighters-S005,S,962
Prizefighters-S006,S,1105
Prizefighters-S007,S,1119
Prizefighters-S008,S,1014
Prizefighters-S009,S,1015
Prizefighters-S010,S,1049
Prizefighters-S011,S,942
Prizefighters-S012,S,1003
Prizefighters-S013,S,989
Prizefighters-S014,S,989
Prizefighters-S015,S,1001
Prizefighters-S016,S,1060
Prizefighters-S017,S,1039
Prizefighters-S018,S,975
Prizefighters-S019,S,1036
Prizefighters-S020,S,962
Prizefighters-S021,S,1055
Prizefighters-S022,S,1094
Prizefighters-S023,S,1004
Prizefighters-S024,S,1069
Prizefighters-S025,S,975
Prizefighters-S026,S,953
Prizefighters-S027,S,1009
Prizefighters-S028,S,989
Prizefighters-S029,S,967`;

const EFFECTS_CSV = `source_type,item,condition_type,effect_name,amount,unit,target,chance_pct,raw,after_seconds
Status,Status-A001,when_hit,Energy,,,,60.0,"When hit, 60% chance to gain 2 Energy",
Status,Status-A002,when_hit,Heal,,,,60.0,"When hit, 60% chance to gain 1 Heal",
Status,Status-A003,when_hit,Slow,,,,,"When hit, apply 1 Slow to the enemy",
Status,Status-A004,when_hit,Corrosion,,,,30.0,"When hit, 30% chance to apply 2 Corrosion to the enemy",
Status,Status-A005,when_hit,Reflect,,,,30.0,"When hit, 30% chance to gain 1 Reflect",
Status,Status-A006,when_hit,Slow,,,,,"When hit, gain 1 Reflect and 3 Slow",
Status,Status-A006,when_hit,Reflect,,,,,"When hit, gain 1 Reflect and 3 Slow",
Status,Status-A008,when_hit,RandomDebuff,,,,60.0,"When hit, 60% chance to apply 1 random debuff to the enemy",
Status,Status-A009,when_hit,Slow,,,,25.0,"When hit, 25% chance to gain 1 Slow",
Status,Status-A010,when_hit,Energy,,,,40.0,"When hit, 40% chance to gain 1 Energy",
Status,Status-B001,when_hit,Energy,,,,60.0,"When hit, 60% chance to gain 2 Energy",
Status,Status-B002,when_hit,Heal,,,,60.0,"When hit, 60% chance to gain 1 Heal",
Status,Status-B003,when_hit,Slow,,,,,"When hit, apply 1 Slow to the enemy",
Status,Status-B004,when_hit,Corrosion,,,,30.0,"When hit, 30% chance to apply 2 Corrosion to the enemy",
Status,Status-B005,when_hit,Reflect,,,,30.0,"When hit, 30% chance to gain 1 Reflect",
Status,Status-B006,when_hit,Slow,,,,,"When hit, gain 1 Reflect and 3 Slow",
Status,Status-B006,when_hit,Reflect,,,,,"When hit, gain 1 Reflect and 3 Slow",
Status,Status-B007,when_hit,Weakness,,,,70.0,"When hit, gain 1 Reflect and 70% chance to gain 1 Weakness",
Status,Status-B007,when_hit,Reflect,,,,70.0,"When hit, gain 1 Reflect and 70% chance to gain 1 Weakness",
Status,Status-B008,when_hit,RandomDebuff,,,,60.0,"When hit, 60% chance to apply 1 random debuff to the enemy",
Status,Status-B009,when_hit,Slow,,,,25.0,"When hit, 25% chance to gain 1 Slow",
Status,Status-B010,when_hit,Energy,,,,40.0,"When hit, 40% chance to gain 1 Energy",
Status,Status-S001,when_hit,Energy,,,,60.0,"When hit, 60% chance to gain 2 Energy",
Status,Status-S003,when_hit,Slow,,,,,"When hit, apply 1 Slow to the enemy",
Status,Status-S004,when_hit,Corrosion,,,,30.0,"When hit, 30% chance to apply 2 Corrosion to the enemy",
Status,Status-S005,when_hit,Reflect,,,,30.0,"When hit, 30% chance to gain 1 Reflect",
Status,Status-S006,when_hit,Slow,,,,,"When hit, gain 1 Reflect and 3 Slow",
Status,Status-S006,when_hit,Reflect,,,,,"When hit, gain 1 Reflect and 3 Slow",
Status,Status-S007,when_hit,Weakness,,,,70.0,"When hit, gain 1 Reflect and 70% chance to gain 1 Weakness",
Status,Status-S007,when_hit,Reflect,,,,70.0,"When hit, gain 1 Reflect and 70% chance to gain 1 Weakness",
Status,Status-S008,when_hit,RandomDebuff,,,,60.0,"When hit, 60% chance to apply 1 random debuff to the enemy",
Status,Status-S009,when_hit,Slow,,,,25.0,"When hit, 25% chance to gain 1 Slow",
Status,Status-S010,when_hit,Energy,,,,40.0,"When hit, 40% chance to gain 1 Energy",
Prizefighters,Prizefighters-A001,when_attacking,Precision,,,,,"When attacking, consume 5 Precisions for a guaranteed crit hit.",
Prizefighters,Prizefighters-A001,when_attacking,GuaranteedCrit,,,,,"When attacking, consume 5 Precisions for a guaranteed crit hit.",
Prizefighters,Prizefighters-A002,when_attacking,Precision,,,,,"When attacking, gain 6 Precisions if no crit hit; instead lose 4.",
Prizefighters,Prizefighters-A003,on_crit,RandomDebuff,,,,,Randomly apply 2 debuffs to the enemy for crit hit,
Prizefighters,Prizefighters-A004,on_crit,Heal,,,,,Restore 8 health for crit hit,
Prizefighters,Prizefighters-A004,on_crit,HP,,,,,Restore 8 health for crit hit,
Prizefighters,Prizefighters-A005,when_attacking,Weakness,,,,40.0,"When attacking, 40% chance to apply 1 Weakness to the enemy",
Prizefighters,Prizefighters-A006,when_attacking,Weakness,,,,,"When attacking, if you have 8+ Precision, remove 8 Precision and apply 2 Weakness to the enemy",
Prizefighters,Prizefighters-A006,when_attacking,Precision,,,,,"When attacking, if you have 8+ Precision, remove 8 Precision and apply 2 Weakness to the enemy",
Prizefighters,Prizefighters-A007,when_attacking,Corrosion,,,,,"When attacking, 5+ Corrosion guarantees a crit hit",
Prizefighters,Prizefighters-A008,when_attacking,Corrosion,,,,60.0,"When attacking, 60% chance to apply 2 Corrosion to the enemy; 20% chance to apply 1 to yourself",
Prizefighters,Prizefighters-A009,when_attacking,Corrosion,,,,,"When attacking, if the enemy has 8+ Corrosion, deal 6 extra damage",
Prizefighters,Prizefighters-A009,when_attacking,ExtraDamage,,,,,"When attacking, if the enemy has 8+ Corrosion, deal 6 extra damage",
Prizefighters,Prizefighters-A010,when_attacking,Slow,,,,,"When attacking, if the enemy has 4+ Slow, convert it to 3 Corrosion",
Prizefighters,Prizefighters-A010,when_attacking,Corrosion,,,,,"When attacking, if the enemy has 4+ Slow, convert it to 3 Corrosion",
Prizefighters,Prizefighters-A010,when_attacking,Convert,,,,,"When attacking, if the enemy has 4+ Slow, convert it to 3 Corrosion",
Prizefighters,Prizefighters-A011,when_attacking,Energy,,,,,"When attacking, if you have 4+ Energy, remove it and apply 2 Corrosion to the enemy",
Prizefighters,Prizefighters-A011,when_attacking,Corrosion,,,,,"When attacking, if you have 4+ Energy, remove it and apply 2 Corrosion to the enemy",
Prizefighters,Prizefighters-A012,when_attacking,Slow,,,,,"When attacking, apply 2 Slow to the enemy",
Prizefighters,Prizefighters-A013,when_attacking,RandomDebuff,,,,60.0,"When attacking, 60% chance to apply 1 random debuff to the enemy",
Prizefighters,Prizefighters-A014,when_attacking,Heal,,,,,"When attacking, if the enemy has Weakness, remove 1 and restore 10 HP",
Prizefighters,Prizefighters-A014,when_attacking,HP,,,,,"When attacking, if the enemy has Weakness, remove 1 and restore 10 HP",
Prizefighters,Prizefighters-A014,when_attacking,Weakness,,,,,"When attacking, if the enemy has Weakness, remove 1 and restore 10 HP",
Prizefighters,Prizefighters-A015,when_attacking,BuffRemove,,,,,"When attacking, randomly remove 1 enemy buff",
Prizefighters,Prizefighters-B001,when_attacking,Precision,,,,,"When attacking, consume 5 Precisions for a guaranteed crit hit.",
Prizefighters,Prizefighters-B001,when_attacking,GuaranteedCrit,,,,,"When attacking, consume 5 Precisions for a guaranteed crit hit.",
Prizefighters,Prizefighters-B002,when_attacking,Precision,,,,,"When attacking, gain 6 Precisions if no crit hit; instead lose 4.",
Prizefighters,Prizefighters-B003,on_crit,RandomDebuff,,,,,Randomly apply 2 debuffs to the enemy for crit hit,
Prizefighters,Prizefighters-B004,on_crit,Heal,,,,,Restore 8 health for crit hit,
Prizefighters,Prizefighters-B004,on_crit,HP,,,,,Restore 8 health for crit hit,
Prizefighters,Prizefighters-B005,when_attacking,Weakness,,,,40.0,"When attacking, 40% chance to apply 1 Weakness to the enemy",
Prizefighters,Prizefighters-B006,when_attacking,Weakness,,,,,"When attacking, if you have 8+ Precision, remove 8 Precision and apply 2 Weakness to the enemy",
Prizefighters,Prizefighters-B006,when_attacking,Precision,,,,,"When attacking, if you have 8+ Precision, remove 8 Precision and apply 2 Weakness to the enemy",
Prizefighters,Prizefighters-B007,when_attacking,Corrosion,,,,,"When attacking, 5+ Corrosion guarantees a crit hit",
Prizefighters,Prizefighters-B008,when_attacking,Corrosion,,,,60.0,"When attacking, 60% chance to apply 2 Corrosion to the enemy; 20% chance to apply 1 to yourself",
Prizefighters,Prizefighters-B009,when_attacking,Corrosion,,,,,"When attacking, if the enemy has 8+ Corrosion, deal 6 extra damage",
Prizefighters,Prizefighters-B009,when_attacking,ExtraDamage,,,,,"When attacking, if the enemy has 8+ Corrosion, deal 6 extra damage",
Prizefighters,Prizefighters-B010,when_attacking,Slow,,,,,"When attacking, if the enemy has 4+ Slow, convert it to 3 Corrosion",
Prizefighters,Prizefighters-B010,when_attacking,Corrosion,,,,,"When attacking, if the enemy has 4+ Slow, convert it to 3 Corrosion",
Prizefighters,Prizefighters-B010,when_attacking,Convert,,,,,"When attacking, if the enemy has 4+ Slow, convert it to 3 Corrosion",
Prizefighters,Prizefighters-B011,when_attacking,Energy,,,,,"When attacking, if you have 4+ Energy, remove it and apply 2 Corrosion to the enemy",
Prizefighters,Prizefighters-B011,when_attacking,Corrosion,,,,,"When attacking, if you have 4+ Energy, remove it and apply 2 Corrosion to the enemy",
Prizefighters,Prizefighters-B012,when_attacking,Slow,,,,,"When attacking, apply 2 Slow to the enemy",
Prizefighters,Prizefighters-B013,when_attacking,RandomDebuff,,,,60.0,"When attacking, 60% chance to apply 1 random debuff to the enemy",
Prizefighters,Prizefighters-B014,when_attacking,Heal,,,,,"When attacking, if the enemy has Weakness, remove 1 and restore 10 HP",
Prizefighters,Prizefighters-B014,when_attacking,HP,,,,,"When attacking, if the enemy has Weakness, remove 1 and restore 10 HP",
Prizefighters,Prizefighters-B014,when_attacking,Weakness,,,,,"When attacking, if the enemy has Weakness, remove 1 and restore 10 HP",
Prizefighters,Prizefighters-B015,when_attacking,BuffRemove,,,,,"When attacking, randomly remove 1 enemy buff",
Prizefighters,Prizefighters-S001,when_attacking,Precision,,,,,"When attacking, consume 5 Precisions for a guaranteed crit hit.",
Prizefighters,Prizefighters-S001,when_attacking,GuaranteedCrit,,,,,"When attacking, consume 5 Precisions for a guaranteed crit hit.",
Prizefighters,Prizefighters-S002,when_attacking,Precision,,,,,"When attacking, gain 6 Precisions if no crit hit; instead lose 4.",
Prizefighters,Prizefighters-S003,on_crit,SelfDamage,,,,50.0,50% chance to deal 10 self-damage for crit hit,
Prizefighters,Prizefighters-S004,on_crit,RandomDebuff,,,,,Randomly apply 2 debuffs to the enemy for crit hit,
Prizefighters,Prizefighters-S005,on_crit,Heal,,,,,Restore 8 health for crit hit,
Prizefighters,Prizefighters-S005,on_crit,HP,,,,,Restore 8 health for crit hit,
Prizefighters,Prizefighters-S008,when_attacking,Weakness,,,,40.0,"When attacking, 40% chance to apply 1 Weakness to the enemy",
Prizefighters,Prizefighters-S009,when_attacking,Slow,,,,,"When attacking, if the enemy has 8+ Slow, convert it to 2 Weakness",
Prizefighters,Prizefighters-S009,when_attacking,Weakness,,,,,"When attacking, if the enemy has 8+ Slow, convert it to 2 Weakness",
Prizefighters,Prizefighters-S009,when_attacking,Convert,,,,,"When attacking, if the enemy has 8+ Slow, convert it to 2 Weakness",
Prizefighters,Prizefighters-S010,when_attacking,Weakness,,,,,"When attacking, if you have 8+ Precision, remove 8 Precision and apply 2 Weakness to the enemy",
Prizefighters,Prizefighters-S010,when_attacking,Precision,,,,,"When attacking, if you have 8+ Precision, remove 8 Precision and apply 2 Weakness to the enemy",
Prizefighters,Prizefighters-S011,hp_threshold,HP,,,,40.0,HP >40%: Sacrifice 10 HP to deal 12 extra damage,
Prizefighters,Prizefighters-S011,hp_threshold,ExtraDamage,,,,40.0,HP >40%: Sacrifice 10 HP to deal 12 extra damage,
Prizefighters,Prizefighters-S011,hp_threshold,SelfDamage,,,,40.0,HP >40%: Sacrifice 10 HP to deal 12 extra damage,
Prizefighters,Prizefighters-S012,hp_threshold,Energy,,,,50.0,HP <50%: Weapon no longer consumes energy,
Prizefighters,Prizefighters-S012,hp_threshold,HP,,,,50.0,HP <50%: Weapon no longer consumes energy,
Prizefighters,Prizefighters-S013,hp_threshold,HP,,,,30.0,HP <30%: Deal 12 extra damage,
Prizefighters,Prizefighters-S013,hp_threshold,ExtraDamage,,,,30.0,HP <30%: Deal 12 extra damage,
Prizefighters,Prizefighters-S014,when_attacking,Corrosion,,,,,"When attacking, 5+ Corrosion guarantees a crit hit",
Prizefighters,Prizefighters-S015,when_attacking,Corrosion,,,,60.0,"When attacking, 60% chance to apply 2 Corrosion to the enemy; 20% chance to apply 1 to yourself",
Prizefighters,Prizefighters-S016,when_attacking,Corrosion,,,,10.0,"When attacking, apply 1 Corrosion to the enemy; also 10% chance to apply 10 Corrosion"`;

const SCENARIOS: Record<ScenarioName, ScenarioConfig> = {
  "Ultimate": {
      name: "Ultimate (Meta)",
      // Updated for 30s Time Limit Win Condition:
      // High HP + Sustain is king. DPS is secondary but must be consistent.
      w_dps: 1.10, 
      w_dpd: 0.80, 
      w_crit: 0.90, 
      w_procs: 1.00, 
      w_drive_eff: 0.60,
      w_hp: 1.50, // Massive weight boost for HP (Winning Condition)
      w_drive: 0.70, 
      w_drive_rec: 0.80,
      tag_w: { 
          "reflect": 2.5, // Reflect = Dmg + Deterrence
          "heal": 2.0, // Heal = HP Gap Creation
          "lifesteal": 2.0, // Lifesteal = HP Gap Creation
          "extradamage": 1.5, 
          "guaranteedcrit": 1.5, 
          "precision": 1.2, 
          "buffremove": 1.5, // Stop enemy bursts
          "slow": 1.2, // Reduce enemy DPS output
          "corrosion": 1.2,
          "weakness": 1.2
      }
  },
  "Iron Wall": {
      name: "Iron Wall",
      w_dps: 0.50, w_dpd: 0.30, w_crit: 0.30, w_procs: 0.20, w_drive_eff: 0.50,
      w_hp: 2.50, w_drive: 1.00, w_drive_rec: 1.50,
      tag_w: { 
          "reflect": 3.0, "heal": 2.5, "hp": 2.0, "slow": 2.0, 
          "lifesteal": 1.5, "weakness": 1.5, "buffremove": 1.0 
      }
  },
  "Burst": {
      name: "Burst",
      w_dps: 1.20, w_dpd: 0.70, w_crit: 0.60, w_procs: 0.35, w_drive_eff: 0.25,
      w_hp: 0.10, w_drive: 0.10, w_drive_rec: 0.10,
      tag_w: { "extradamage": 2.0, "guaranteedcrit": 1.5, "precision": 0.9, "overload": 0.9, "energy": 0.3, "selfdamage": -0.6 }
  },
  "Endurance": {
      name: "Endurance",
      w_dps: 0.35, w_dpd: 0.25, w_crit: 0.20, w_procs: 0.30, w_drive_eff: 0.15,
      w_hp: 1.20, w_drive: 0.60, w_drive_rec: 0.90,
      tag_w: { "heal": 2.2, "lifesteal": 1.8, "reflect": 1.0, "energy": 0.6, "selfdamage": -1.0, "overload": -0.2 }
  },
  "Control": {
      name: "Control",
      w_dps: 0.45, w_dpd: 0.20, w_crit: 0.15, w_procs: 0.75, w_drive_eff: 0.10,
      w_hp: 0.15, w_drive: 0.20, w_drive_rec: 0.20,
      tag_w: { "slow": 2.0, "weakness": 1.8, "corrosion": 1.2, "randomdebuff": 1.3, "buffremove": 0.6 }
  },
  "Anti-buff": {
      name: "Anti-buff",
      w_dps: 0.40, w_dpd: 0.20, w_crit: 0.20, w_procs: 0.60, w_drive_eff: 0.10,
      w_hp: 0.15, w_drive: 0.20, w_drive_rec: 0.20,
      tag_w: { "buffremove": 3.0, "randomdebuff": 1.0, "weakness": 0.8, "slow": 0.6 }
  },
  "Balanced": {
      name: "Balanced",
      w_dps: 0.80, w_dpd: 0.45, w_crit: 0.40, w_procs: 0.45, w_drive_eff: 0.20,
      w_hp: 0.55, w_drive: 0.35, w_drive_rec: 0.45,
      tag_w: { 
          "extradamage": 1.0, "guaranteedcrit": 0.8, "precision": 0.6, "heal": 0.9, 
          "lifesteal": 0.7, "reflect": 0.5, "slow": 0.8, "weakness": 0.8, "corrosion": 0.7, 
          "buffremove": 0.9, "randomdebuff": 0.7, "randompositive": 0.4, "selfdamage": -0.6 
      }
  }
};

// --- Logic Helpers ---

const getLoadoutAnalysis = (loadout: Loadout): { strategy: string, pros: string[], cons: string[] } => {
    const allItems = [loadout.status, ...loadout.prizefighters, ...loadout.cds].filter((i): i is Item => !!i);
    const tags = new Set<string>();
    allItems.forEach(i => i.tags.forEach(t => tags.add(t)));

    let strategy = "Balanced Fighter";
    const pros: string[] = [];
    const cons: string[] = [];

    // Strategy Determination
    if (tags.has('reflect') && (tags.has('heal') || tags.has('lifesteal'))) strategy = "Reflect & Sustain";
    else if (tags.has('guaranteedcrit') && tags.has('precision')) strategy = "Critical Burst";
    else if (tags.has('corrosion') && tags.has('extradamage')) strategy = "DoT (Corrosion)";
    else if (tags.has('slow') && tags.has('weakness')) strategy = "Control Freak";
    else if (tags.has('buffremove')) strategy = "Anti-Meta Stripper";

    // Pros
    if ((tags.has('heal') || tags.has('lifesteal')) && tags.has('reflect')) pros.push("Widans HP gap passively (High Win Rate).");
    else if (tags.has('heal') || tags.has('lifesteal')) pros.push("Strong sustainability.");
    
    if (tags.has('guaranteedcrit')) pros.push("High burst potential.");
    if (tags.has('reflect') && !tags.has('heal')) pros.push("Punishes aggressive opponents.");
    if (tags.has('buffremove')) pros.push("Counters buff-reliant opponents.");
    if (tags.has('precision')) pros.push("Reliable damage output.");

    // Cons
    if (!tags.has('heal') && !tags.has('lifesteal')) cons.push("No sustain; vulnerable to HP loss over time.");
    if (tags.has('selfdamage') && !tags.has('heal')) cons.push("Self-damage puts you at a disadvantage.");
    if (tags.has('reflect') && !tags.has('hp')) cons.push("Reflect weak without high HP pool.");
    if (tags.has('procs') && !tags.has('precision')) cons.push("RNG reliant (luck based).");

    if (pros.length === 0) pros.push("Solid all-round stats.");
    if (cons.length === 0) cons.push("Low specialization.");

    return { strategy, pros, cons };
};

const normalizeItems = (items: Item[]): Item[] => {
    const statsToNorm = [
        'dps_base', 'damage_per_drive', 'crit_rate_pct', 'procs_per_min', 'drive_cost', 
        'max_hp', 'max_drive', 'drive_recovery', 'attack_power_avg'
    ];

    const bounds: Record<string, {min: number, max: number}> = {};

    ['Status', 'Prizefighters', 'CD'].forEach(type => {
        const typeItems = items.filter(i => i.type === type);
        statsToNorm.forEach(stat => {
            const values = typeItems.map(i => i.stats[stat]).filter(v => v !== undefined && !isNaN(v));
            if (values.length > 0) {
                const min = Math.min(...values);
                const max = Math.max(...values);
                bounds[`${type}_${stat}`] = { min, max };
            }
        });
    });

    return items.map(item => {
        const n_stats: Record<string, number> = {};
        statsToNorm.forEach(stat => {
            const val = item.stats[stat];
            if (val !== undefined && !isNaN(val)) {
                const b = bounds[`${item.type}_${stat}`];
                if (b && b.max > b.min) {
                    let norm = (val - b.min) / (b.max - b.min);
                    if (stat === 'drive_cost') {
                        n_stats['n_drive_cost_inv'] = 1.0 - norm;
                    } else {
                        n_stats[`n_${stat}`] = norm;
                    }
                } else {
                    n_stats[`n_${stat}`] = 0; 
                    if(stat === 'drive_cost') n_stats['n_drive_cost_inv'] = 0;
                }
            } else {
                 n_stats[`n_${stat}`] = 0;
            }
        });
        return { ...item, n_stats };
    });
};

const calculateEP = (loadout: Loadout): number => {
  let score = 0;
  if (loadout.status) score += loadout.status.ep_value;
  loadout.prizefighters.forEach(pf => { if (pf) score += pf.ep_value; });
  loadout.cds.forEach(cd => { if (cd) score += cd.ep_value; });
  return score;
};

const calculateSynergy = (tags: Set<string>): { bonus: number, breakdown: string[] } => {
    let bonus = 0;
    const breakdown: string[] = [];
    const has = (t: string) => tags.has(t);

    if (has('guaranteedcrit') && has('precision')) {
        bonus += 1.25;
        breakdown.push('Synergy: Crit+Precision (+1.25)');
    }
    if (has('corrosion') && has('extradamage')) {
        bonus += 0.85;
        breakdown.push('Synergy: Corr+ExDmg (+0.85)');
    }
    if (has('convert') && has('heal') && has('precision')) {
        bonus += 0.75;
        breakdown.push('Synergy: Cnv+Heal+Prec (+0.75)');
    }
    // NEW: "Iron Wall" Synergy
    if (has('reflect') && (has('heal') || has('lifesteal'))) {
        bonus += 1.50; // Massive bonus for Reflect + Sustain
        breakdown.push('Synergy: Reflect + Sustain (+1.50)');
    }
    if (has('slow') && has('reflect')) {
        bonus += 0.75; 
        breakdown.push('Synergy: Slow + Reflect (+0.75)');
    }

    if (has('selfdamage') && !(has('heal') || has('lifesteal'))) {
        bonus -= 0.80;
        breakdown.push('Penalty: SelfDmg no sustain (-0.80)');
    }

    return { bonus, breakdown };
};

const calculateItemPower = (item: Item, sc: ScenarioConfig): number => {
    let val = 0;
    
    // 1. Metric Score
    if (item.type === 'Prizefighters') {
        val += sc.w_dps * (item.n_stats['n_dps_base'] || 0);
        val += sc.w_dpd * (item.n_stats['n_damage_per_drive'] || 0);
        val += sc.w_crit * (item.n_stats['n_crit_rate_pct'] || 0);
        val += sc.w_procs * (item.n_stats['n_procs_per_min'] || 0);
        val += sc.w_drive_eff * (item.n_stats['n_drive_cost_inv'] || 0);
    } 
    else if (item.type === 'Status') {
        val += sc.w_hp * (item.n_stats['n_max_hp'] || 0);
        val += sc.w_drive * (item.n_stats['n_max_drive'] || 0);
        val += sc.w_drive_rec * (item.n_stats['n_drive_recovery'] || 0);
    } 
    else if (item.type === 'CD') {
        let mult = 0.85;
        const cond = (item.condition_type || '').toLowerCase();
        if (cond.includes('always')) mult = 1.0;
        else if (cond.includes('battlestart') || cond.includes('battle start')) mult = 0.75;
        else if (cond.includes('every') || cond.includes('second')) mult = 0.90;
        
        let tagScore = 0;
        item.tags.forEach(t => {
            const w = sc.tag_w[t] || 0;
            tagScore += w;
        });
        return tagScore * mult; 
    }

    // 2. Tag Score (Additive)
    item.tags.forEach(t => {
        const w = sc.tag_w[t] || 0;
        val += w;
    });

    return val;
};

const calculateTotalPower = (loadout: Loadout, sc: ScenarioConfig): { score: number, breakdown: string[] } => {
    const allItems = [loadout.status, ...loadout.prizefighters, ...loadout.cds].filter((i): i is Item => !!i);
    let totalScore = 0;
    
    allItems.forEach(item => {
        totalScore += calculateItemPower(item, sc);
    });

    const allTags = new Set<string>();
    allItems.forEach(i => i.tags.forEach(t => allTags.add(t)));
    
    const syn = calculateSynergy(allTags);
    totalScore += syn.bonus;

    // Apply Scaling to Integer (xxxx format)
    const scaledScore = Math.round(totalScore * POWER_SCALE);

    const breakdown = [
        `Base Score: ${Math.round((totalScore - syn.bonus) * POWER_SCALE)}`,
        ...syn.breakdown.map(b => {
             // Extract multiplier from string if possible or just show raw
             return b;
        })
    ];

    return { score: scaledScore, breakdown };
};

const calculateLoadoutTotalStats = (loadout: Loadout) => {
    const stats = {
        max_hp: 0,
        max_drive: 0,
        drive_recovery: 0,
        dps: 0,
        crit_rate: 0,
        drive_cost: 0,
        tags: new Set<string>()
    };

    const allItems = [loadout.status, ...loadout.prizefighters, ...loadout.cds].filter((i): i is Item => !!i);
    
    allItems.forEach(i => {
        if(i.stats.max_hp) stats.max_hp += i.stats.max_hp;
        if(i.stats.max_drive) stats.max_drive += i.stats.max_drive;
        if(i.stats.drive_recovery) stats.drive_recovery += i.stats.drive_recovery;
        if(i.stats.dps_base) stats.dps += i.stats.dps_base;
        if(i.stats.crit_rate_pct) stats.crit_rate += i.stats.crit_rate_pct;
        if(i.stats.drive_cost) stats.drive_cost += i.stats.drive_cost;
        i.tags.forEach(t => stats.tags.add(t));
    });

    // Avg drive cost if multiple weapons
    const weaponCount = loadout.prizefighters.filter(x => x).length;
    if(weaponCount > 1) stats.drive_cost /= weaponCount;

    return stats;
}

const parseData = (): Item[] => {
    const items: Item[] = [];
    const itemsMap = new Map<string, Item>();

    const parseCSV = (csv: string) => {
        const lines = csv.trim().split('\n');
        const headers = lines[0].split(',').map(h => h.trim());
        return lines.slice(1).map(line => {
            const values: string[] = [];
            let current = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === ',' && !inQuotes) {
                    values.push(current.trim());
                    current = '';
                } else {
                    current += char;
                }
            }
            values.push(current.trim());
            
            const row: any = {};
            headers.forEach((h, i) => {
                if(i < values.length) row[h] = values[i];
            });
            return row;
        });
    };

    // 1. Parse Status Items
    const statusData = parseCSV(STATUS_LOOKUP_CSV);
    statusData.forEach((row: any) => {
        const ep = parseInt(row.T_value) || 0;
        const item: Item = {
            id: row.item,
            name: row.item,
            type: 'Status',
            tier: row.tier,
            stats: { max_hp: ep * 2, max_drive: 5, drive_recovery: 100 }, // Mock stats based on EP
            n_stats: {},
            tags: [],
            ep_value: ep,
            owned: true,
            detailed_effects: [],
            source_row: row
        };
        itemsMap.set(row.item, item);
        items.push(item);
    });

    // 2. Parse Prizefighters
    const pfData = parseCSV(PF_LOOKUP_CSV);
    pfData.forEach((row: any) => {
        const rel = parseInt(row.points_rel) || 0;
        const ep = 2500 + rel; // Estimated base
        const item: Item = {
            id: row.item,
            name: row.item,
            type: 'Prizefighters',
            tier: row.tier,
            stats: { 
                dps_base: ep / 5, 
                damage_per_drive: 50, 
                crit_rate_pct: 5, 
                procs_per_min: 0, 
                drive_cost: 30 
            },
            n_stats: {},
            tags: [],
            ep_value: ep,
            owned: true,
            detailed_effects: [],
            source_row: row
        };
        itemsMap.set(row.item, item);
        items.push(item);
    });

    // 3. CDs
    Object.entries(CD_DB).forEach(([id, data]) => {
        const item: Item = {
            id: id,
            name: id,
            type: 'CD',
            tier: 'S', // Default all CDs to S for now
            stats: {},
            n_stats: {},
            tags: [...data.tags],
            condition_type: data.condition,
            ep_value: data.ep,
            owned: true,
            detailed_effects: [],
            source_row: data
        };
        itemsMap.set(id, item);
        items.push(item);
    });

    // 4. Parse Effects
    const effectsData = parseCSV(EFFECTS_CSV);
    effectsData.forEach((row: any) => {
        const item = itemsMap.get(row.item);
        if (item) {
            item.detailed_effects.push(row);
            // Infer tags from effect name if not present
            if (row.effect_name) {
                const tag = row.effect_name.toLowerCase().replace(/\s+/g, '');
                // Map common tags to standardized tags used in logic
                const validTags = [
                    'reflect', 'heal', 'lifesteal', 'extradamage', 'guaranteedcrit', 'precision', 
                    'buffremove', 'slow', 'corrosion', 'weakness', 'overload', 'energy', 
                    'randomdebuff', 'randompositive', 'selfdamage', 'hp', 'convert'
                ];
                
                // Simple mapping
                if (validTags.includes(tag)) {
                    if (!item.tags.includes(tag)) item.tags.push(tag);
                } else if (tag === 'randomdebuff') {
                     if (!item.tags.includes('randomdebuff')) item.tags.push('randomdebuff');
                } else if (tag === 'hp') {
                     if (!item.tags.includes('hp')) item.tags.push('hp'); // Sometimes HP is used for sustain
                }
            }
        }
    });

    return normalizeItems(items);
};

// --- Components ---

const TierLegend = () => (
    <div className="flex gap-2 items-center bg-[#0a0a12] p-2 rounded border border-gray-800 text-[10px] mb-4">
        <span className="text-gray-500 font-bold uppercase mr-1">Rarity:</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-400 shadow-[0_0_5px_rgba(250,204,21,0.5)]"></span> S-Tier (Gold)</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400"></span> A-Tier (Purple)</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400"></span> B-Tier (Blue)</span>
    </div>
);

const TierBadge = ({ tier, isCD }: { tier: string, isCD: boolean }) => {
    let colorClass = "bg-gray-800 text-gray-400 border-gray-600";
    if (isCD) {
        colorClass = "bg-yellow-900/30 text-yellow-500 border-yellow-600";
    } else {
        if (tier === 'S') colorClass = "bg-yellow-900/30 text-yellow-400 border-yellow-600 shadow-[0_0_5px_rgba(234,179,8,0.2)]";
        if (tier === 'A') colorClass = "bg-purple-900/30 text-purple-400 border-purple-600";
        if (tier === 'B') colorClass = "bg-blue-900/30 text-blue-400 border-blue-600";
    }

    return (
        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${colorClass} inline-flex items-center justify-center min-w-[24px]`}>
            {tier}
        </span>
    );
}

const CustomItemSelect = ({ type, value, onChange, label, className, allItems, onInspect }: any) => {
    const [isOpen, setIsOpen] = useState(false);
    const [tierFilter, setTierFilter] = useState<string[]>(['S', 'A', 'B']);
    const ref = useRef<HTMLDivElement>(null);

    // Filter Items
    const available = useMemo(() => {
        return allItems
            .filter((i: Item) => i.type === type && tierFilter.includes(i.tier))
            .sort((a: Item, b: Item) => b.ep_value - a.ep_value);
    }, [allItems, type, tierFilter]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleTier = (t: string) => {
        if (tierFilter.includes(t)) {
            if (tierFilter.length > 1) setTierFilter(tierFilter.filter(x => x !== t));
        } else {
            setTierFilter([...tierFilter, t]);
        }
    };

    const getItemColor = (item: Item) => {
        if (item.type === 'CD') return "text-yellow-400 group-hover:text-yellow-200";
        if (item.tier === 'S') return "text-yellow-400 group-hover:text-yellow-200";
        if (item.tier === 'A') return "text-purple-400 group-hover:text-purple-200";
        return "text-blue-400 group-hover:text-blue-200";
    };

    return (
        <div className={`flex flex-col ${className}`} ref={ref}>
            <div className="flex justify-between items-end mb-1">
                 <label className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">
                    {label} 
                    {type === 'Prizefighters' && <span className="ml-1 text-[9px] text-gray-600 normal-case font-normal">(Main Weapon)</span>}
                 </label>
            </div>
            
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <button 
                        className="w-full bg-[#1a1a2e] border border-gray-700 hover:border-gray-500 rounded px-3 py-2 text-sm text-left flex justify-between items-center transition-colors focus:border-[var(--neon-blue)]"
                        onClick={() => setIsOpen(!isOpen)}
                    >
                        <span className={value ? getItemColor(value) : "text-gray-500"}>
                            {value ? `${value.name}` : "-- EMPTY SLOT --"}
                        </span>
                        <ChevronDown size={14} className={`transition-transform text-gray-500 ${isOpen ? 'rotate-180' : ''}`}/>
                    </button>

                    {isOpen && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-[#0a0a12] border border-gray-700 rounded shadow-xl z-50 flex flex-col max-h-[300px]">
                            {/* Filter Header */}
                            <div className="p-2 border-b border-gray-800 flex gap-1 justify-center bg-[#13131f]">
                                {['S', 'A', 'B'].map(tier => (
                                    <button 
                                        key={tier}
                                        onClick={(e) => { e.stopPropagation(); toggleTier(tier); }}
                                        className={`text-[10px] font-bold px-3 py-1 rounded border transition-all ${
                                            tierFilter.includes(tier) 
                                            ? tier === 'S' ? 'bg-yellow-900/50 border-yellow-600 text-yellow-400' 
                                              : tier === 'A' ? 'bg-purple-900/50 border-purple-600 text-purple-400'
                                              : 'bg-blue-900/50 border-blue-600 text-blue-400'
                                            : 'bg-gray-900 border-gray-700 text-gray-600 hover:bg-gray-800'
                                        }`}
                                    >
                                        Tier {tier}
                                    </button>
                                ))}
                            </div>

                            {/* List */}
                            <div className="overflow-y-auto flex-1 p-1 space-y-0.5">
                                <button
                                     onClick={() => { onChange(null); setIsOpen(false); }}
                                     className="w-full text-left px-3 py-2 text-xs text-gray-500 hover:bg-gray-800 rounded mb-1 border border-transparent hover:border-gray-700"
                                >
                                    -- Clear Slot --
                                </button>
                                {available.length === 0 && <div className="text-center p-4 text-xs text-gray-600">No items match filter</div>}
                                {available.map(item => (
                                    <button
                                        key={item.id}
                                        onClick={() => { onChange(item); setIsOpen(false); }}
                                        className="w-full text-left px-2 py-1.5 hover:bg-[#1a1a2e] rounded group flex justify-between items-center border border-transparent hover:border-gray-800"
                                    >
                                        <div className="flex items-center gap-2">
                                            <TierBadge tier={item.tier} isCD={item.type === 'CD'} />
                                            <span className={`text-xs font-bold ${getItemColor(item)}`}>{item.name}</span>
                                        </div>
                                        <span className="text-[10px] font-mono text-gray-500">{item.ep_value} EP</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
                <button 
                    onClick={() => onInspect(value || null)}
                    disabled={!value}
                    className={`p-2 rounded transition-colors ${value ? 'bg-gray-800 hover:bg-[var(--neon-blue)] hover:text-black text-[var(--neon-blue)]' : 'bg-gray-900 text-gray-700 cursor-not-allowed'}`}
                    title="Inspect Item"
                >
                    <Info size={18}/>
                </button>
            </div>
            {value && (
                <div className="mt-1 flex justify-between text-[10px] text-gray-400 px-1">
                <span>{value.type === 'Prizefighters' ? 'PF' : value.type}</span>
                <span>EP: {value.ep_value}</span>
                </div>
            )}
        </div>
    );
};

const LoadoutBuilder: React.FC<{ items: Item[], config: ScenarioConfig, scenario: ScenarioName, onUnlockGodMode: () => void }> = ({ items, config, scenario, onUnlockGodMode }) => {
  const [loadout, setLoadout] = useState<Loadout>({
    status: null,
    prizefighters: [null, null],
    cds: [null, null, null]
  });
  
  const [inspectedItem, setInspectedItem] = useState<Item|null>(null);
  const [showTop5, setShowTop5] = useState(false);
  const [top5Results, setTop5Results] = useState<OptimizerResult[]>([]);
  const [calculatingTop5, setCalculatingTop5] = useState(false);
  const [summaryMode, setSummaryMode] = useState<'stats' | 'effects'>('stats');

  // Default Baseline: 2224 EP
  useEffect(() => {
    if (items.length > 0 && !loadout.status) {
       const s = items.find(i => i.name === 'Status-B001');
       const pf1 = items.find(i => i.name === 'Prizefighters-B001');
       const pf2 = items.find(i => i.name === 'Prizefighters-B002');
       if (s && pf1 && pf2) {
           setLoadout({
               status: s,
               prizefighters: [pf1, pf2],
               cds: [null, null, null]
           });
       }
    }
  }, [items]);

  const ep = useMemo(() => calculateEP(loadout), [loadout]);
  const power = useMemo(() => calculateTotalPower(loadout, config), [loadout, config]);
  const totalStats = useMemo(() => calculateLoadoutTotalStats(loadout), [loadout]);
  const allEffects = useMemo(() => {
      const all: EffectRow[] = [];
      [loadout.status, ...loadout.prizefighters, ...loadout.cds].forEach(i => {
          if(i) all.push(...i.detailed_effects);
      });
      return all;
  }, [loadout]);

  const resetToBaseline = () => {
     const s = items.find(i => i.name === 'Status-B001');
     const pf1 = items.find(i => i.name === 'Prizefighters-B001');
     const pf2 = items.find(i => i.name === 'Prizefighters-B002');
     if (s && pf1 && pf2) setLoadout({status: s, prizefighters: [pf1, pf2], cds: [null,null,null]});
  };

  const calculateTop5 = async () => {
      setCalculatingTop5(true);
      setShowTop5(true);
      await new Promise(r => setTimeout(r, 50)); 
      
      // Mini optimization logic for top 5
      const pool = items; // Use all items
      const ultConfig = SCENARIOS["Ultimate"]; // Always calculate based on Ultimate for God Mode
      
      type ScoredItem = { item: Item, baseScore: number };
      const scoredItems: ScoredItem[] = pool.map(item => ({ item, baseScore: calculateItemPower(item, ultConfig) }));

      // Pruning
      const limit = 8;
      const topStatus = scoredItems.filter(x => x.item.type === 'Status').sort((a,b) => b.baseScore - a.baseScore).slice(0, limit);
      const topPF = scoredItems.filter(x => x.item.type === 'Prizefighters').sort((a,b) => b.baseScore - a.baseScore).slice(0, limit);
      const topCD = scoredItems.filter(x => x.item.type === 'CD').sort((a,b) => b.baseScore - a.baseScore).slice(0, limit*2);

      const generated: OptimizerResult[] = [];
      const getCombinations = (arr: ScoredItem[], k: number): ScoredItem[][] => {
        if (k === 0) return [[]];
        if (arr.length === 0) return [];
        const [head, ...tail] = arr;
        return [...getCombinations(tail, k - 1).map(c => [head, ...c]), ...getCombinations(tail, k)];
      };

      const pfCombos = getCombinations(topPF, 2);
      const cdCombos = getCombinations(topCD, 3);
      
      let lastYield = performance.now();
      for (const s of topStatus) {
        for (const pf of pfCombos) {
            if (performance.now() - lastYield > 15) { await new Promise(r => setTimeout(r, 0)); lastYield = performance.now(); }
            for (const cd of cdCombos) {
                const ids = new Set([s.item.id, pf[0].item.id, pf[1].item.id, cd[0].item.id, cd[1].item.id, cd[2].item.id]);
                if (ids.size === 6) {
                    let totalPower = s.baseScore + pf[0].baseScore + pf[1].baseScore + cd[0].baseScore + cd[1].baseScore + cd[2].baseScore;
                    const allTags = new Set<string>();
                    [s.item, pf[0].item, pf[1].item, cd[0].item, cd[1].item, cd[2].item].forEach(i => i.tags.forEach(t => allTags.add(t)));
                    totalPower += calculateSynergy(allTags).bonus;
                    
                    const tempLoadout = { status: s.item, prizefighters: [pf[0].item, pf[1].item], cds: [cd[0].item, cd[1].item, cd[2].item] } as Loadout;
                    const analysis = getLoadoutAnalysis(tempLoadout);

                    generated.push({
                        loadout: tempLoadout,
                        ep: 0, // calc later if needed
                        power: Math.round(totalPower * POWER_SCALE),
                        breakdown: [],
                        analysis
                    });
                }
            }
        }
      }
      generated.sort((a,b) => b.power - a.power);
      setTop5Results(generated.slice(0, 5));
      setCalculatingTop5(false);
  };

  const applyLoadout = (l: Loadout) => {
      setLoadout(l);
  }

  return (
    <div className="space-y-6">
      
      {/* Top Stats Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#13131f] p-4 rounded-lg border-l-4 border-[var(--neon-blue)] flex items-center justify-between shadow-lg">
             <div>
                 <div className="text-gray-400 text-xs uppercase tracking-widest font-bold">Equipment Score</div>
                 <div className="text-4xl font-mono text-white font-bold tracking-tight">{ep.toFixed(0)}</div>
             </div>
             <Shield className="text-[var(--neon-blue)] opacity-50" size={40} />
          </div>

          <div className="bg-[#13131f] p-4 rounded-lg border-l-4 border-[var(--neon-pink)] flex items-center justify-between shadow-lg">
             <div>
                 <div className="text-gray-400 text-xs uppercase tracking-widest font-bold">Power Score</div>
                 <div className="text-4xl font-mono text-[var(--neon-pink)] font-bold tracking-tight">{power.score.toFixed(0)}</div>
             </div>
             <Zap className="text-[var(--neon-pink)] opacity-50" size={40} />
          </div>

          {/* God Mode Button Area */}
          <div className="lg:col-span-2 bg-[#13131f] p-4 rounded-lg border border-yellow-600/50 flex flex-col md:flex-row items-center justify-between gap-4 shadow-[0_0_15px_rgba(234,179,8,0.1)] relative overflow-hidden group">
             <div className="absolute inset-0 bg-gradient-to-r from-yellow-900/10 to-transparent opacity-50 pointer-events-none"></div>
             <div className="relative z-10 flex items-center gap-4">
                <div className="bg-yellow-500/20 p-3 rounded-full border border-yellow-500/50">
                    <Crown className="text-yellow-400" size={24}/>
                </div>
                <div>
                    <h3 className="text-white font-bold uppercase tracking-widest text-sm">Have All Items?</h3>
                    <p className="text-[10px] text-gray-400">Unlock the God Tier Loadout (Top 5 Ultimate Builds)</p>
                </div>
             </div>
             <button 
                onClick={onUnlockGodMode}
                className="relative z-10 bg-yellow-500 hover:bg-yellow-400 text-black font-bold py-2 px-6 rounded shadow-[0_0_10px_rgba(234,179,8,0.5)] transition-all hover:scale-105 flex items-center gap-2 uppercase text-xs tracking-widest animate-pulse"
             >
                <Crown size={16}/> Show Ultimate Build
             </button>
          </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Column: Builder + Top 5 */}
        <div className="lg:col-span-2 space-y-6">
            <div className="bg-[#13131f] p-6 rounded-lg border border-gray-800 relative">
                <div className="absolute top-4 right-4 text-gray-700"><Layers size={120} strokeWidth={0.5}/></div>
                
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <Crosshair className="text-[var(--neon-green)]"/> 
                        Loadout Configuration
                    </h3>
                    <button 
                        onClick={resetToBaseline}
                        className="text-[10px] text-gray-500 hover:text-white flex items-center gap-1 uppercase"
                    >
                        <RotateCcw size={12}/> Reset Defaults
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Column 1: Core */}
                    <div className="space-y-6">
                        <div className="bg-[#0a0a12] p-4 rounded border border-blue-900/30">
                            <h4 className="text-[var(--neon-blue)] font-bold text-xs uppercase mb-4 flex items-center gap-2"><Activity size={14}/> Core Status</h4>
                            <CustomItemSelect 
                                type="Status" label="Status Item" allItems={items} value={loadout.status} 
                                onChange={(v:any) => setLoadout({...loadout, status: v})}
                                onInspect={setInspectedItem}
                            />
                        </div>
                    </div>

                    {/* Column 2: Weapons */}
                    <div className="space-y-6">
                        <div className="bg-[#0a0a12] p-4 rounded border border-pink-900/30">
                            <h4 className="text-[var(--neon-pink)] font-bold text-xs uppercase mb-4 flex items-center gap-2"><Shield size={14}/> Prizefighters</h4>
                            <CustomItemSelect type="Prizefighters" label="Left Hand" className="mb-4" allItems={items} value={loadout.prizefighters[0]} 
                                onChange={(v:any) => {
                                const newPf = [...loadout.prizefighters] as [Item|null, Item|null];
                                newPf[0] = v;
                                setLoadout({...loadout, prizefighters: newPf});
                                }} 
                                onInspect={setInspectedItem}
                            />
                            <CustomItemSelect type="Prizefighters" label="Right Hand" allItems={items} value={loadout.prizefighters[1]} 
                                onChange={(v:any) => {
                                const newPf = [...loadout.prizefighters] as [Item|null, Item|null];
                                newPf[1] = v;
                                setLoadout({...loadout, prizefighters: newPf});
                                }} 
                                onInspect={setInspectedItem}
                            />
                        </div>
                    </div>

                    {/* Column 3: Modules */}
                    <div className="space-y-6">
                        <div className="bg-[#0a0a12] p-4 rounded border border-green-900/30">
                            <h4 className="text-[var(--neon-green)] font-bold text-xs uppercase mb-4 flex items-center gap-2"><Cpu size={14}/> CD Modules</h4>
                            <CustomItemSelect type="CD" label="Slot 1" className="mb-4" allItems={items} value={loadout.cds[0]} 
                                onChange={(v:any) => {
                                const newCds = [...loadout.cds] as [Item|null, Item|null, Item|null];
                                newCds[0] = v;
                                setLoadout({...loadout, cds: newCds});
                                }} 
                                onInspect={setInspectedItem}
                            />
                            <CustomItemSelect type="CD" label="Slot 2" className="mb-4" allItems={items} value={loadout.cds[1]} 
                                onChange={(v:any) => {
                                const newCds = [...loadout.cds] as [Item|null, Item|null, Item|null];
                                newCds[1] = v;
                                setLoadout({...loadout, cds: newCds});
                                }} 
                                onInspect={setInspectedItem}
                            />
                            <CustomItemSelect type="CD" label="Slot 3" allItems={items} value={loadout.cds[2]} 
                                onChange={(v:any) => {
                                const newCds = [...loadout.cds] as [Item|null, Item|null, Item|null];
                                newCds[2] = v;
                                setLoadout({...loadout, cds: newCds});
                                }} 
                                onInspect={setInspectedItem}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Top 5 Ultimate Section - Now inside Left Column */}
            <div className="bg-[#13131f] rounded-lg border border-gray-700 p-6 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                    <Crown size={150} />
                </div>
                
                <div className="flex justify-between items-center mb-6 relative z-10">
                    <div>
                        <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                            <span className="text-yellow-500">Ultimate</span> God Tier Loadouts
                        </h3>
                        <p className="text-gray-500 text-sm">Top 5 scoring combinations for the current Meta.</p>
                    </div>
                    {!showTop5 ? (
                        <button 
                            onClick={calculateTop5}
                            className="bg-yellow-600 hover:bg-yellow-500 text-black font-bold py-3 px-8 rounded shadow-[0_0_20px_rgba(202,138,4,0.4)] transition-all flex items-center gap-2"
                        >
                            <Flame size={20}/> REVEAL TOP 5
                        </button>
                    ) : (
                        <button 
                            onClick={() => setShowTop5(false)}
                            className="text-gray-500 hover:text-white text-xs underline"
                        >
                            Hide Results
                        </button>
                    )}
                </div>

                {showTop5 && (
                    <div className="relative z-10">
                        {calculatingTop5 ? (
                            <div className="h-40 flex items-center justify-center gap-3 text-yellow-500">
                                <Activity className="animate-spin" size={32}/>
                                <span className="font-mono text-lg animate-pulse">CRUNCHING MILLIONS OF COMBINATIONS...</span>
                            </div>
                        ) : (
                            <div>
                                <TierLegend />
                                <div className="grid grid-cols-1 gap-3">
                                    {top5Results.map((res, i) => (
                                        <div key={i} className="bg-[#0a0a12] border border-gray-800 p-4 rounded flex flex-col gap-4 hover:border-yellow-900/50 transition-colors group">
                                            {/* Top Row: Items & Score */}
                                            <div className="flex items-center gap-4">
                                                <div className="text-2xl font-bold text-gray-600 w-8">#{i+1}</div>
                                                <div className="flex-1 grid grid-cols-1 md:grid-cols-6 gap-2 items-center">
                                                    {/* Status */}
                                                    <div className="md:col-span-1 flex items-center gap-2 text-blue-300">
                                                        <div className="w-1 h-8 bg-blue-500 rounded-full"></div>
                                                        <div className="flex flex-col">
                                                            <span className="text-[10px] text-gray-500 font-bold uppercase">Core</span>
                                                            <div className="flex items-center gap-1">
                                                                <TierBadge tier={res.loadout.status?.tier || ''} isCD={false}/>
                                                                <span className="text-xs font-bold truncate max-w-[80px]">{res.loadout.status?.name}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {/* Weapons */}
                                                    <div className="md:col-span-2 flex items-center gap-2 text-pink-300 border-l border-gray-800 pl-4">
                                                        <div className="w-1 h-8 bg-pink-500 rounded-full"></div>
                                                        <div className="flex flex-col">
                                                            <span className="text-[10px] text-gray-500 font-bold uppercase">Weapons</span>
                                                            <div className="text-xs flex flex-col gap-1">
                                                                <div className="flex items-center gap-1">
                                                                     <TierBadge tier={res.loadout.prizefighters[0]?.tier || ''} isCD={false}/>
                                                                     <span className="font-bold">{res.loadout.prizefighters[0]?.name}</span>
                                                                </div>
                                                                <div className="flex items-center gap-1">
                                                                     <TierBadge tier={res.loadout.prizefighters[1]?.tier || ''} isCD={false}/>
                                                                     <span className="font-bold">{res.loadout.prizefighters[1]?.name}</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {/* CDs */}
                                                    <div className="md:col-span-2 flex items-center gap-2 text-green-300 border-l border-gray-800 pl-4">
                                                        <div className="w-1 h-8 bg-green-500 rounded-full"></div>
                                                        <div className="flex flex-col">
                                                            <span className="text-[10px] text-gray-500 font-bold uppercase">Modules</span>
                                                            <div className="text-[10px] flex flex-wrap gap-1">
                                                                {res.loadout.cds.map((cd, j) => (
                                                                    <div key={j} className="flex items-center gap-1 bg-gray-900 px-1 rounded border border-gray-800">
                                                                        <span className="w-1.5 h-1.5 rounded-full bg-yellow-500"></span>
                                                                        <span>{cd?.name}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {/* Score */}
                                                    <div className="md:col-span-1 text-right">
                                                        <div className="text-2xl font-bold text-[var(--neon-pink)] font-mono">{res.power}</div>
                                                        <div className="text-[9px] text-gray-500 uppercase">Power Score</div>
                                                    </div>
                                                </div>
                                                <button 
                                                    onClick={() => applyLoadout(res.loadout)}
                                                    className="px-4 py-2 bg-gray-800 hover:bg-white hover:text-black rounded text-xs font-bold transition-colors opacity-0 group-hover:opacity-100"
                                                >
                                                    APPLY
                                                </button>
                                            </div>

                                            {/* Bottom Row: Analysis */}
                                            {res.analysis && (
                                                <div className="bg-[#1a1a2e] p-3 rounded border border-gray-800 text-xs">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <span className="bg-yellow-900/30 text-yellow-400 border border-yellow-700 px-2 py-0.5 rounded uppercase font-bold text-[10px] flex items-center gap-1">
                                                            <Swords size={10}/> {res.analysis.strategy}
                                                        </span>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div>
                                                            <span className="text-green-400 font-bold flex items-center gap-1 mb-1"><TrendingUp size={12}/> Key Advantages</span>
                                                            <ul className="list-disc list-inside text-gray-400 space-y-0.5">
                                                                {res.analysis.pros.map((pro, idx) => <li key={idx}>{pro}</li>)}
                                                            </ul>
                                                        </div>
                                                        <div>
                                                            <span className="text-red-400 font-bold flex items-center gap-1 mb-1"><AlertTriangle size={12}/> Risks</span>
                                                            <ul className="list-disc list-inside text-gray-400 space-y-0.5">
                                                                {res.analysis.cons.map((con, idx) => <li key={idx}>{con}</li>)}
                                                            </ul>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>

        {/* Inspector Panel - Dynamic Height */}
        <div className="lg:col-span-1 flex flex-col min-h-[600px]">
             {inspectedItem ? (
                 <div className="bg-[#13131f] p-5 rounded-lg border border-gray-700 flex flex-col relative animate-in fade-in slide-in-from-right-4 duration-300 min-h-full">
                    <button onClick={() => setInspectedItem(null)} className="absolute top-4 right-4 text-gray-500 hover:text-white"><X size={20}/></button>
                    <div className="flex justify-between items-start mb-4 border-b border-gray-700 pb-4 pr-8">
                        <div>
                             <h4 className="font-bold text-white text-lg leading-tight">{inspectedItem.name}</h4>
                             <div className="flex items-center gap-2 mt-2">
                                <TierBadge tier={inspectedItem.tier} isCD={inspectedItem.type === 'CD'} />
                                <span className="text-xs text-gray-400">{inspectedItem.type}</span>
                             </div>
                        </div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto pr-2 space-y-4 custom-scrollbar">
                        <div className="bg-[#0a0a12] p-3 rounded">
                            <h5 className="text-[10px] text-gray-500 uppercase font-bold mb-2">Base Stats</h5>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                {Object.entries(inspectedItem.stats).map(([k,v]) => {
                                    if(k.startsWith('n_')) return null;
                                    return (
                                        <div key={k} className="flex justify-between border-b border-gray-800 pb-1">
                                            <span className="capitalize text-gray-400">{k.replace(/_/g,' ')}</span>
                                            <span className="font-mono text-white">{(v as number).toFixed(0)}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {inspectedItem.detailed_effects.length > 0 && (
                            <div>
                                <h5 className="text-[10px] text-gray-500 uppercase font-bold mb-2">Effects</h5>
                                <div className="space-y-2">
                                    {inspectedItem.detailed_effects.map((eff, idx) => (
                                        <div key={idx} className="bg-[#0a0a12] p-2 rounded border-l-2 border-[var(--neon-green)]">
                                            <div className="flex justify-between items-start">
                                                <span className="text-sm font-bold text-gray-200">{eff.effect_name}</span>
                                                {eff.amount && <span className="text-xs font-mono text-[var(--neon-pink)] bg-gray-900 px-1 rounded">{eff.amount}{eff.unit}</span>}
                                            </div>
                                            <div className="text-[10px] text-gray-500 mt-1 italic leading-tight">{eff.raw}</div>
                                            {eff.condition_type && <div className="mt-1 text-[9px] text-gray-600 bg-gray-900 inline-block px-1 rounded uppercase tracking-wider">{eff.condition_type}</div>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {inspectedItem.tags.length > 0 && (
                             <div>
                                 <h5 className="text-[10px] text-gray-500 uppercase font-bold mb-2">Synergy Tags</h5>
                                 <div className="flex flex-wrap gap-1.5">
                                    {inspectedItem.tags.map(t => (
                                        <span key={t} className="bg-gray-800 border border-gray-700 px-2 py-1 rounded text-[10px] uppercase text-gray-300">{t}</span>
                                    ))}
                                 </div>
                             </div>
                        )}
                    </div>
                 </div>
            ) : (
                <div className="bg-[#13131f] p-5 rounded-lg border border-gray-700 min-h-full flex flex-col">
                    <div className="mb-4 border-b border-gray-700 pb-4">
                        <h4 className="font-bold text-white text-lg flex items-center gap-2">
                            <Activity className="text-[var(--neon-blue)]"/> Live Loadout Summary
                        </h4>
                        
                        {/* Tabs */}
                        <div className="flex bg-[#0a0a12] p-1 rounded mt-3 border border-gray-800">
                             <button 
                                onClick={() => setSummaryMode('stats')}
                                className={`flex-1 text-xs font-bold py-1.5 rounded transition-all flex items-center justify-center gap-1 ${summaryMode === 'stats' ? 'bg-gray-800 text-white shadow' : 'text-gray-500 hover:text-gray-300'}`}
                             >
                                <BarChart3 size={12}/> Stats
                             </button>
                             <button 
                                onClick={() => setSummaryMode('effects')}
                                className={`flex-1 text-xs font-bold py-1.5 rounded transition-all flex items-center justify-center gap-1 ${summaryMode === 'effects' ? 'bg-gray-800 text-white shadow' : 'text-gray-500 hover:text-gray-300'}`}
                             >
                                <List size={12}/> Global Effects
                             </button>
                        </div>
                    </div>

                    <div className="flex-1">
                        {summaryMode === 'stats' ? (
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-[#0a0a12] p-3 rounded border border-gray-800">
                                        <span className="text-[10px] text-gray-500 uppercase block">Total HP</span>
                                        <span className="text-xl font-mono text-green-400 font-bold">{totalStats.max_hp.toFixed(0)}</span>
                                    </div>
                                    <div className="bg-[#0a0a12] p-3 rounded border border-gray-800">
                                        <span className="text-[10px] text-gray-500 uppercase block">Total DPS</span>
                                        <span className="text-xl font-mono text-red-400 font-bold">{totalStats.dps.toFixed(0)}</span>
                                    </div>
                                    <div className="bg-[#0a0a12] p-3 rounded border border-gray-800">
                                        <span className="text-[10px] text-gray-500 uppercase block">Crit Rate</span>
                                        <span className="text-xl font-mono text-yellow-400 font-bold">{totalStats.crit_rate.toFixed(1)}%</span>
                                    </div>
                                    <div className="bg-[#0a0a12] p-3 rounded border border-gray-800">
                                        <span className="text-[10px] text-gray-500 uppercase block">Avg Drive Cost</span>
                                        <span className="text-xl font-mono text-blue-400 font-bold">{totalStats.drive_cost.toFixed(1)}</span>
                                    </div>
                                </div>

                                <div>
                                    <span className="text-[10px] text-gray-500 uppercase block mb-2 font-bold">Active Synergies</span>
                                    <div className="space-y-1">
                                        {power.breakdown.filter(b => b.includes('Synergy') || b.includes('Penalty')).length === 0 && (
                                            <span className="text-xs text-gray-600 italic">No synergies active</span>
                                        )}
                                        {power.breakdown.filter(b => b.includes('Synergy') || b.includes('Penalty')).map((b, i) => (
                                            <div key={i} className={`text-xs px-2 py-1 rounded border ${b.includes('Penalty') ? 'bg-red-900/20 border-red-900 text-red-400' : 'bg-green-900/20 border-green-900 text-green-400'}`}>
                                                {b}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3 h-full overflow-y-auto pr-1 custom-scrollbar max-h-[500px]">
                                <div className="mb-2">
                                     <span className="text-[10px] text-gray-500 uppercase block mb-2 font-bold flex items-center gap-1"><BookOpen size={10}/> Active Tags</span>
                                     <div className="flex flex-wrap gap-1">
                                        {Array.from(totalStats.tags).map(t => (
                                            <span key={t} className="px-2 py-0.5 rounded bg-gray-800 text-[10px] text-gray-300 border border-gray-700">{t}</span>
                                        ))}
                                     </div>
                                </div>
                                <span className="text-[10px] text-gray-500 uppercase block font-bold">Passive Effects List</span>
                                {allEffects.length === 0 && <span className="text-xs text-gray-600 italic">No effects found.</span>}
                                {allEffects.map((eff, i) => (
                                    <div key={i} className="bg-[#0a0a12] p-2 rounded border-l-2 border-[var(--neon-blue)] text-xs text-gray-300">
                                        <span className="font-bold text-white block mb-0.5">{eff.effect_name}</span>
                                        {eff.raw}
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="bg-gray-800/50 p-3 rounded text-center mt-6 border border-gray-700 border-dashed">
                            <Info size={24} className="mx-auto text-gray-600 mb-2"/>
                            <p className="text-[10px] text-gray-400">Click the <Info size={10} className="inline"/> icon on any item slot to view detailed item statistics.</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
      </div>
    </div>
  );
};

const Optimizer: React.FC<{ 
    items: Item[], 
    config: ScenarioConfig, 
    scenario: ScenarioName, 
    setScenario: (s:ScenarioName) => void, 
    autoRun: boolean,
    setAutoRun: (b: boolean) => void 
}> = ({ items, config, scenario, setScenario, autoRun, setAutoRun }) => {
  const [results, setResults] = useState<OptimizerResult[]>([]);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [constraints, setConstraints] = useState({
    ownedOnly: true,
    topN: 50,
    pruningLimit: 8,
  });

  // Effect to handle Auto Run (God Mode)
  useEffect(() => {
      if (autoRun && items.length > 0) {
          // Immediately trigger with 'Ultimate' constraints
          // Lowering pruningLimit to 12 prevents freeze (from 20)
          runOptimization({ ownedOnly: false, topN: 5, pruningLimit: 12 });
          setAutoRun(false); // consume trigger
      }
  }, [autoRun, items]);

  const runOptimization = async (customConstraints?: Partial<typeof constraints>) => {
    setIsOptimizing(true);
    // Yield to let UI update state
    await new Promise(r => setTimeout(r, 50)); 

    const activeConstraints = { ...constraints, ...(customConstraints || {}) };
    if (customConstraints) setConstraints(activeConstraints);

    try {
      const t0 = performance.now();
      
      const pool = items.filter(i => activeConstraints.ownedOnly ? i.owned : true);
      
      type ScoredItem = { item: Item, baseScore: number };

      const scoredItems: ScoredItem[] = pool.map(item => ({
          item,
          baseScore: calculateItemPower(item, config)
      }));

      const topStatus = scoredItems.filter(x => x.item.type === 'Status')
                          .sort((a,b) => b.baseScore - a.baseScore).slice(0, activeConstraints.pruningLimit);
      
      const topPF = scoredItems.filter(x => x.item.type === 'Prizefighters')
                      .sort((a,b) => b.baseScore - a.baseScore).slice(0, activeConstraints.pruningLimit);
      
      // Limit CDs significantly because combinatorics explode here (nCr)
      const topCD = scoredItems.filter(x => x.item.type === 'CD')
                      .sort((a,b) => b.baseScore - a.baseScore).slice(0, activeConstraints.pruningLimit * 2); 

      const generated: OptimizerResult[] = [];
      
      const getCombinations = (arr: ScoredItem[], k: number): ScoredItem[][] => {
        if (k === 0) return [[]];
        if (arr.length === 0) return [];
        const [head, ...tail] = arr;
        const withHead = getCombinations(tail, k - 1).map(c => [head, ...c]);
        const withoutHead = getCombinations(tail, k);
        return [...withHead, ...withoutHead];
      };

      const pfCombos = getCombinations(topPF, 2);
      const cdCombos = getCombinations(topCD, 3);
      
      let lastYield = performance.now();
      const YIELD_INTERVAL = 15; // Yield every 15ms to keep 60fps

      for (const s of topStatus) {
        for (const pf of pfCombos) {
            
            // Chunking to prevent freeze
            if (performance.now() - lastYield > YIELD_INTERVAL) {
                await new Promise(r => setTimeout(r, 0));
                lastYield = performance.now();
            }

          for (const cd of cdCombos) {
            const loadout: Loadout = {
              status: s.item,
              prizefighters: [pf[0].item, pf[1].item],
              cds: [cd[0].item, cd[1].item, cd[2].item]
            };
            
            // Check uniqueness of IDs
            const ids = new Set([s.item.id, pf[0].item.id, pf[1].item.id, cd[0].item.id, cd[1].item.id, cd[2].item.id]);
            if (ids.size === 6) {
               let totalPower = s.baseScore + pf[0].baseScore + pf[1].baseScore + cd[0].baseScore + cd[1].baseScore + cd[2].baseScore;
               
               const allTags = new Set<string>();
               [s.item, pf[0].item, pf[1].item, cd[0].item, cd[1].item, cd[2].item].forEach(i => i.tags.forEach(t => allTags.add(t)));
               
               const synergy = calculateSynergy(allTags);
               totalPower += synergy.bonus;

               const ep = calculateEP(loadout);
               const scaledPower = Math.round(totalPower * POWER_SCALE);
               
               generated.push({
                 loadout,
                 ep,
                 power: scaledPower,
                 breakdown: []
               });
            }
          }
        }
      }

      generated.sort((a,b) => b.power - a.power);
      setResults(generated.slice(0, activeConstraints.topN));
      
      const t1 = performance.now();
      console.log(`Optimization took ${(t1-t0).toFixed(0)}ms.`);

    } catch (e) {
      console.error(e);
    } finally {
      setIsOptimizing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#13131f] p-6 rounded-lg border border-gray-700 shadow-lg">
        <h3 className="text-xl font-bold mb-6 flex items-center gap-2 border-b border-gray-800 pb-4">
             <BarChart3 className="text-[var(--neon-blue)]"/> Optimizer Settings
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-end">
           <div className="bg-[#0a0a12] p-3 rounded border border-gray-800">
             <label className="text-xs text-gray-500 uppercase font-bold block mb-2">Scenario Target</label>
             <select 
              value={scenario} 
              onChange={(e) => setScenario(e.target.value as ScenarioName)}
              className="w-full bg-[#1a1a2e] border border-[var(--neon-pink)] text-[var(--neon-pink)] rounded p-2 font-bold focus:outline-none"
             >
               {Object.keys(SCENARIOS).map(k => <option key={k} value={k}>{k}</option>)}
             </select>
           </div>
           
           <div className="bg-[#0a0a12] p-3 rounded border border-gray-800">
             <label className="text-xs text-gray-500 uppercase font-bold block mb-2">Search Depth</label>
             <select 
              value={constraints.pruningLimit} 
              onChange={(e) => setConstraints({...constraints, pruningLimit: parseInt(e.target.value)})}
              className="w-full bg-[#1a1a2e] border border-gray-700 rounded p-2 text-white focus:outline-none"
             >
               <option value="5">Fast (Top 5 items)</option>
               <option value="8">Balanced (Top 8)</option>
               <option value="12">Deep (Top 12)</option>
               <option value="20">Ultra (Top 20)</option>
             </select>
           </div>

            <div className="bg-[#0a0a12] p-3 rounded border border-gray-800 flex items-center h-[74px]">
             <label className="flex items-center gap-3 cursor-pointer w-full">
                <input 
                    type="checkbox" 
                    checked={constraints.ownedOnly} 
                    onChange={(e) => setConstraints({...constraints, ownedOnly: e.target.checked})} 
                    className="w-5 h-5 accent-[var(--neon-blue)] rounded bg-gray-700 border-gray-600"
                />
                <span className="text-sm font-bold text-gray-300">Use Owned Items Only</span>
             </label>
           </div>

           <button 
             onClick={() => runOptimization()}
             disabled={isOptimizing || items.length === 0}
             className="h-[74px] bg-[var(--neon-green)] text-black font-bold rounded hover:bg-[#00ff88] disabled:opacity-50 flex flex-col items-center justify-center gap-1 transition-all shadow-[0_0_15px_rgba(0,255,157,0.3)] hover:shadow-[0_0_25px_rgba(0,255,157,0.5)]"
           >
             {isOptimizing ? <Activity className="animate-spin" size={24}/> : <Play size={24} fill="black"/>}
             <span className="uppercase tracking-widest text-sm">{isOptimizing ? "Analyzing..." : "Run Analysis"}</span>
           </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="bg-[#13131f] rounded-lg border border-gray-700 overflow-hidden shadow-lg">
          <div className="bg-[#0a0a12] p-4 border-b border-gray-800 flex justify-between items-center">
             <h4 className="font-bold text-white flex items-center gap-2"><Trophy className="text-yellow-400" size={16}/> Top Results</h4>
             <span className="text-xs text-gray-500">{results.length} loadouts found</span>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0a0a12] text-gray-500 uppercase font-bold text-[10px] tracking-wider">
              <tr>
                <th className="p-4 w-16">Rank</th>
                <th className="p-4 w-32 text-[var(--neon-pink)]">Power Score</th>
                <th className="p-4 w-32 text-[var(--neon-blue)]">EP Score</th>
                <th className="p-4">Loadout Composition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {results.map((res, i) => (
                <tr key={i} className="hover:bg-[#1a1a2e] transition-colors group">
                  <td className="p-4 font-mono text-gray-400">#{i+1}</td>
                  <td className="p-4 font-bold text-[var(--neon-pink)] text-xl font-mono">{res.power}</td>
                  <td className="p-4 font-mono text-[var(--neon-blue)] text-lg">{res.ep.toFixed(0)}</td>
                  <td className="p-4">
                    <div className="flex gap-2 items-center flex-wrap">
                      <div className="flex items-center bg-gray-900 rounded border border-blue-900/50 px-2 py-1">
                          <span className="w-2 h-2 rounded-full bg-blue-400 mr-2"></span>
                          <span className="text-xs font-bold text-gray-300">{res.loadout.status?.name}</span>
                          <span className="ml-1 text-[9px] text-gray-600">T{res.loadout.status?.tier}</span>
                      </div>
                      
                      <div className="text-gray-700">/</div>

                      {res.loadout.prizefighters.map((pf, j) => (
                        <div key={j} className="flex items-center bg-gray-900 rounded border border-pink-900/50 px-2 py-1">
                            <span className="w-2 h-2 rounded-full bg-pink-400 mr-2"></span>
                            <span className="text-xs font-bold text-gray-300">{pf?.name}</span>
                            <span className="ml-1 text-[9px] text-gray-600">T{pf?.tier}</span>
                        </div>
                      ))}

                      <div className="text-gray-700">/</div>
                      
                      {res.loadout.cds.map((cd, j) => (
                        <div key={j} className="flex items-center bg-gray-900 rounded border border-green-900/50 px-2 py-1">
                            <span className="w-2 h-2 rounded-full bg-green-400 mr-2"></span>
                            <span className="text-xs font-bold text-gray-300">{cd?.name}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const App = () => {
    const [activeTab, setActiveTab] = useState<'builder' | 'optimizer'>('builder');
    const [scenario, setScenario] = useState<ScenarioName>('Ultimate');
    const [items, setItems] = useState<Item[]>([]);
    const [autoRun, setAutoRun] = useState(false);

    useEffect(() => {
        const data = parseData();
        setItems(data);
    }, []);

    const config = useMemo(() => SCENARIOS[scenario], [scenario]);

    return (
        <div className="min-h-screen bg-[#05050a] text-gray-300 font-sans selection:bg-[var(--neon-blue)] selection:text-black pb-20"
             style={{
                 '--neon-blue': '#00f3ff',
                 '--neon-pink': '#ff00ff',
                 '--neon-green': '#00ff9d',
                 '--neon-purple': '#bd00ff'
             } as React.CSSProperties}
        >
             {/* Header */}
             <header className="bg-[#0a0a12] border-b border-gray-800 sticky top-0 z-50 backdrop-blur-md bg-opacity-80">
                <div className="container mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="bg-gradient-to-br from-[var(--neon-blue)] to-[var(--neon-purple)] w-8 h-8 rounded flex items-center justify-center text-black font-bold text-lg">
                            <Zap size={20} fill="black"/>
                        </div>
                        <h1 className="text-xl font-bold text-white tracking-tight">
                            Street Fighter AA <span className="text-[var(--neon-blue)]">PRO</span>
                        </h1>
                        <span className="text-[10px] bg-gray-800 text-gray-400 px-2 py-0.5 rounded uppercase font-bold ml-2">Beta</span>
                    </div>

                    <nav className="flex gap-1 bg-gray-900/50 p-1 rounded-lg border border-gray-800">
                        <button 
                            onClick={() => setActiveTab('builder')}
                            className={`px-4 py-2 rounded text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 ${activeTab === 'builder' ? 'bg-[#1a1a2e] text-white shadow-[0_0_10px_rgba(0,0,0,0.5)]' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                            <Crosshair size={14}/> Builder
                        </button>
                        <button 
                            onClick={() => setActiveTab('optimizer')}
                            className={`px-4 py-2 rounded text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 ${activeTab === 'optimizer' ? 'bg-[#1a1a2e] text-white shadow-[0_0_10px_rgba(0,0,0,0.5)]' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                            <Cpu size={14}/> Optimizer
                        </button>
                    </nav>
                </div>
             </header>

             <main className="container mx-auto px-6 py-8">
                {activeTab === 'builder' ? (
                    <LoadoutBuilder 
                        items={items} 
                        config={config} 
                        scenario={scenario} 
                        onUnlockGodMode={() => {
                            setAutoRun(true);
                            setActiveTab('optimizer');
                        }}
                    />
                ) : (
                    <Optimizer 
                        items={items} 
                        config={config} 
                        scenario={scenario} 
                        setScenario={setScenario}
                        autoRun={autoRun}
                        setAutoRun={setAutoRun}
                    />
                )}
             </main>
        </div>
    );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);