(function () {
  'use strict';
  const G = (window.BonfireGame = window.BonfireGame || {});
  const KEY = 'bonfire_forest_guardian_v2';

  const DEFAULT_DATA = {
    embers: 25,
    bestNight: 0,
    totalRuns: 0,
    totalWolves: 0,
    muted: false,
    meta: {
      start_supply: 0,
      ember_axe: 0,
      cedar_armor: 0,
    },
  };

  function cloneDefault() {
    return {
      embers: DEFAULT_DATA.embers, codex: {}, tap:false,
      bestNight: DEFAULT_DATA.bestNight,
      totalRuns: DEFAULT_DATA.totalRuns,
      totalWolves: DEFAULT_DATA.totalWolves,
      muted: DEFAULT_DATA.muted,
      meta: Object.assign({}, DEFAULT_DATA.meta),
    };
  }

  G.Storage = {
    data: cloneDefault(),

    load() {
      try {
        const current = window.localStorage.getItem(KEY);
        const raw = current || window.localStorage.getItem('bonfire_forest_guardian_v1');
        if (!raw) {
          this.data = cloneDefault();
          return this.data;
        }
        const parsed = JSON.parse(raw);
        this.data = Object.assign(cloneDefault(), parsed);
        this.data.meta = Object.assign({}, DEFAULT_DATA.meta, parsed.meta || {});
        if (!current) this.save();
      } catch (e) {
        this.data = cloneDefault();
      }
      return this.data;
    },

    save() {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (e) {
        // Ignore storage quota / private mode issues gracefully
      }
    },

    addEmbers(amount) {
      if (amount <= 0) return;
      this.data.embers += Math.floor(amount);
      this.save();
    },

    recordRun(survivedNight, wolvesKilled) {
      this.data.totalRuns += 1;
      this.data.totalWolves += wolvesKilled;
      if (survivedNight > this.data.bestNight) {
        this.data.bestNight = survivedNight;
      }
      this.save();
    },

    getMetaCost(upgradeDef) {
      const lv = this.data.meta[upgradeDef.id] || 0;
      if (lv >= upgradeDef.maxLevel) return null;
      return upgradeDef.baseCost + lv * upgradeDef.stepCost;
    },

    buyMeta(upgradeId) {
      const def = G.CONFIG.META_UPGRADES.find((u) => u.id === upgradeId);
      if (!def) return false;
      const cost = this.getMetaCost(def);
      if (cost === null || this.data.embers < cost) return false;
      this.data.embers -= cost;
      this.data.meta[upgradeId] = (this.data.meta[upgradeId] || 0) + 1;
      this.save();
      return true;
    },
  };
})();
