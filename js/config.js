(function () {
  'use strict';
  const G = (window.BonfireGame = window.BonfireGame || {});

  G.CONFIG = {
    WORLD: { WIDTH:4200, CAMP_X:2100, ZONES:{camp:190, meadow:420, near:1200, edge:1350, far:2000, wall:2100} },
    CAMERA:{ DEAD_L:.35, DEAD_R:.65, SMOOTH:.18, LOOKAHEAD:.10, CAMP_SETTLE:.6 },
    DAY_DURATION_BY_DAY:[70,60,60,62,64,66,70],
    NEAR_LAYOUT:{trees:[470,805,975], ores:[650,1140], jitter:60, minGap:110},
    FAR_LAYOUT:{oaks:[1510,1840], richOre:[1665], chestSlots:[1420,1700,1950], monsterBand:[1550,1950]},
    LANDMARKS:{sign:210, log:900, stele:1250, wall:2020},
    MONSTERS:{
      boar:{hp:90, patrol:60, range:170, warn:.6, dash:320, attack:.7, dmg:18, stun:1, fragment:.35},
      scout:{hp:60, patrol:90, range:220, warn:.45, dash:380, attack:.4, dmg:10, stun:.6, fragment:.2}
    },
    EQUIPMENT:[
      ['淬火重斧','icon_axe_tempered',[25,40,60]],['猎狼皮甲','icon_armor_wolfhide',[30,50,80]],
      ['疾风红靴','icon_boots_redwind',[12,18,25]],['火石护符','icon_charm_flint',[10,15,22]]
    ],
    WORLD_WIDTH: 4200,
    CAMP_X: 2100,
    CABIN_X: 2010,
    TOWER_X: 2120,
    BONFIRE_X: 2180,
    FENCE_LEFT_X: 1925,
    FENCE_RIGHT_X: 2275,
    GROUND_RATIO: 0.735,
    DAY_DURATION: 70,
    MAX_STORY_NIGHT: 7,

    HERO: {
      SPEED: 185,
      MELEE_RANGE: 76,
      GATHER_RANGE: 90, DRAW_H:84, IFRAME:.5, STAND_GAP:18, CAMP_HEAL:[8,12,18],
      BASE_AXE_DMG: 20,
      BASE_SWING_CD: 0.56,
      MAX_HP: 100,
    },

    UPGRADES: {
      cabin: {
        id: 'cabin',
        name: '木屋',
        maxLevel: 3,
        costs: [
          null,
          { wood: 26, ore: 6 },
          { wood: 52, ore: 18 },
        ],
        maxHpByLevel: [120, 210, 320],
        desc: ['杉木小屋', '加固木屋 +90耐久', '铁木堡垒 +110耐久'],
      },
      tower: {
        id: 'tower',
        name: '箭塔',
        maxLevel: 3,
        costs: [
          { wood: 22, ore: 4 },
          { wood: 36, ore: 12 },
          { wood: 58, ore: 24 },
        ],
        dmgByLevel: [0, 20, 34, 52],
        cdByLevel: [99, 1.45, 1.15, 0.88],
        rangeByLevel: [0, 320, 380, 440],
        desc: ['建箭塔自动射箭', '箭矢增伤 + 射速', '高塔远射 + 强火矢'],
      },
      bonfire: {
        id: 'bonfire',
        name: '篝火',
        maxLevel: 3,
        costs: [
          null,
          { wood: 20, ore: 5 },
          { wood: 42, ore: 15 },
        ],
        radiusByLevel: [150, 220, 290],
        burnDpsByLevel: [6, 15, 28],
        healByLevel: [1.2, 2.6, 4.5],
        desc: ['石圈篝火', '暖光扩大 + 灼烧', '烈焰营火 + 强回复'],
      },
      axe: {
        id: 'axe',
        name: '伐木斧',
        maxLevel: 4,
        costs: [
          null,
          { wood: 16, ore: 4 },
          { wood: 32, ore: 12 },
          { wood: 52, ore: 22 },
        ],
        dmgMult: [1.0, 1.38, 1.82, 2.35],
        gatherBonus: [0, 2, 4, 7],
        desc: ['铁斧', '快砍 +38%伤害', '重斧 +82%伤害', '炽金战斧 +135%'],
      },
    },

    ROGUE_CARDS: [
      {
        id: 'flame_tower',
        name: '火焰箭塔',
        icon: 'card_flame_tower',
        maxStars: 3,
        shortDesc: '箭塔附带灼烧并提升射速',
        detail: '若未建箭塔则免费获1级；箭矢点燃恶狼每秒额外灼烧，射速+18%。',
      },
      {
        id: 'double_chop',
        name: '双倍伐木',
        icon: 'card_double_chop',
        maxStars: 3,
        shortDesc: '伐木双倍产出且移速提升',
        detail: '每次挥斧砍树额外掉落+45%木材，白昼移动速度+14%。',
      },
      {
        id: 'bonfire_burn',
        name: '篝火灼烧',
        icon: 'card_bonfire_burn',
        maxStars: 3,
        shortDesc: '篝火光圈灼烧狼群并减速',
        detail: '篝火范围+35px，踏入光圈的恶狼持续受到烈焰灼烧并减速20%。',
      },
      {
        id: 'whirl_axe',
        name: '旋风重斧',
        icon: 'card_whirl_axe',
        maxStars: 3,
        shortDesc: '扩大挥斧横扫范围与击退',
        detail: '挥斧可同时横扫多只恶狼，击退增强且伤害+25%。',
      },
      {
        id: 'thorn_fence',
        name: '荆棘木栅',
        icon: 'card_thorn_fence',
        maxStars: 3,
        shortDesc: '架设尖木栅阻挡并反伤恶狼',
        detail: '营地左右建起尖木栅栏，阻挡狼群冲锋并反弹高额尖刺伤害。',
      },
      {
        id: 'ore_crit',
        name: '金矿暴击',
        icon: 'card_ore_crit',
        maxStars: 3,
        shortDesc: '挖矿暴产且攻击附带高暴击',
        detail: '采矿产出+60%，主角挥斧获得+22%暴击率（1.8倍伤害）。',
      },
      {
        id: 'warm_soup',
        name: '暖汤回血',
        icon: 'card_warm_soup',
        maxStars: 3,
        shortDesc: '立回木屋耐久且每夜自愈',
        detail: '立刻回复木屋35%耐久并提升上限+30，后续每黎明额外回复20%。',
      },
      {
        id: 'arrow_rain',
        name: '连射箭雨',
        icon: 'card_arrow_rain',
        maxStars: 3,
        shortDesc: '箭塔齐射多支火箭扫荡狼潮',
        detail: '若未建箭塔则免费获1级；每次射击额外齐射+1支追踪火箭。',
      },
    ],

    META_UPGRADES: [
      {
        id: 'start_supply',
        name: '初始储备',
        maxLevel: 5,
        baseCost: 15,
        stepCost: 15,
        effectText: (lv) => `开局木材 +${lv * 14} / 矿石 +${lv * 4}`,
      },
      {
        id: 'ember_axe',
        name: '淬火斧刃',
        maxLevel: 5,
        baseCost: 18,
        stepCost: 18,
        effectText: (lv) => `永久挥斧伤害 +${lv * 15}%`,
      },
      {
        id: 'cedar_armor',
        name: '厚实杉木',
        maxLevel: 5,
        baseCost: 18,
        stepCost: 18,
        effectText: (lv) => `永久木屋耐久 +${lv * 28}`,
      },
    ],

    getWaveConfig(night) {
      const presets = {
        1: { title: '初夜狼踪', total: 6, alphaChance: 0, spawnInterval: 2.35, hpMult: 0.9, dmgMult: 0.85, speedMult: 0.95, boss: false },
        2: { title: '林间双翼', total: 10, alphaChance: 0, spawnInterval: 1.95, hpMult: 1.08, dmgMult: 0.95, speedMult: 1.0, boss: false },
        3: { title: '狼潮合围', total: 14, alphaChance: 0.14, spawnInterval: 1.7, hpMult: 1.25, dmgMult: 1.05, speedMult: 1.05, boss: false },
        4: { title: '赤眼头狼', total: 16, alphaChance: 0.28, spawnInterval: 1.55, hpMult: 1.45, dmgMult: 1.15, speedMult: 1.1, boss: false },
        5: { title: '寒风狂袭', total: 20, alphaChance: 0.34, spawnInterval: 1.38, hpMult: 1.72, dmgMult: 1.25, speedMult: 1.14, boss: false },
        6: { title: '暗月围营', total: 24, alphaChance: 0.4, spawnInterval: 1.25, hpMult: 2.0, dmgMult: 1.38, speedMult: 1.18, boss: false },
        7: { title: '血月狼王', total: 16, alphaChance: 0.45, spawnInterval: 1.4, hpMult: 2.25, dmgMult: 1.48, speedMult: 1.2, boss: true },
      };
      if (presets[night]) return presets[night];
      const extra = night - 7;
      return {
        title: `无尽狼潮 · 极夜`,
        total: 20 + extra * 4,
        alphaChance: Math.min(0.65, 0.45 + extra * 0.04),
        spawnInterval: Math.max(0.75, 1.25 - extra * 0.06),
        hpMult: 2.35 + extra * 0.45,
        dmgMult: 1.5 + extra * 0.2,
        speedMult: Math.min(1.42, 1.2 + extra * 0.03),
        boss: night % 3 === 1 || night % 5 === 0,
      };
    },
  };
})();
