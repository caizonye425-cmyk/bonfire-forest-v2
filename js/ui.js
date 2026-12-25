(function () {
  'use strict';
  const G = (window.BonfireGame = window.BonfireGame || {});

  const UPGRADE_ICON_MAP = {
    cabin: (lv) => `assets/cabin_lv${Math.min(3, Math.max(1, lv))}.png`,
    tower: () => 'assets/tower.png',
    bonfire: () => 'assets/bonfire.png',
    axe: () => 'assets/card_double_chop.png',
  };

  class UIController {
    constructor(game) {
      this.game = game;
      this.el = {
        phaseBadge: document.getElementById('hud-phase'),
        woodCount: document.getElementById('hud-wood'),
        oreCount: document.getElementById('hud-ore'),
        hpFill: document.getElementById('hud-hp-fill'),
        hpText: document.getElementById('hud-hp-text'),
        muteBtn: document.getElementById('btn-mute'),
        bossBarWrap: document.getElementById('boss-bar-wrap'),
        bossHpFill: document.getElementById('boss-hp-fill'),
        bossName: document.getElementById('boss-name'),
        emergencyBtn: document.getElementById('btn-emergency-rain'),
        phaseBanner: document.getElementById('phase-banner'),
        touchHint: document.getElementById('touch-hint'),

        // Title / Meta
        titleOverlay: document.getElementById('title-overlay'),
        titleBest: document.getElementById('title-best'),
        titleEmbers: document.getElementById('title-embers'),
        btnStart: document.getElementById('btn-start'),
        btnOpenMeta: document.getElementById('btn-open-meta'),

        // Meta modal
        metaModal: document.getElementById('meta-modal'),
        metaEmbers: document.getElementById('meta-embers'),
        metaList: document.getElementById('meta-list'),
        btnCloseMeta: document.getElementById('btn-close-meta'),

        // Bottom camp dock
        dockCamp: document.getElementById('dock-camp'),
        dockStatusText: document.getElementById('dock-status-text'),
        dockTimerBar: document.getElementById('dock-timer-fill'),
        btnSkipDay: document.getElementById('btn-skip-day'),
        upgradeGrid: document.getElementById('upgrade-grid'),

        // Dawn Rogue Drawer
        dockRogue: document.getElementById('dock-rogue'),
        rogueSubtitle: document.getElementById('rogue-subtitle'),
        rogueCards: document.getElementById('rogue-cards'),
        btnAdReroll: document.getElementById('btn-ad-reroll'),
        btnAdTakeAll: document.getElementById('btn-ad-take-all'),

        // Simulated Reward Ad modal
        adModal: document.getElementById('ad-modal'),
        adTitle: document.getElementById('ad-title'),
        adTimer: document.getElementById('ad-timer'),
        adProgressFill: document.getElementById('ad-progress-fill'),

        // Result / Victory modal
        resultModal: document.getElementById('result-modal'),
        resultBadge: document.getElementById('result-badge'),
        resultTitle: document.getElementById('result-title'),
        resultDesc: document.getElementById('result-desc'),
        resultStats: document.getElementById('result-stats'),
        btnResultPrimary: document.getElementById('btn-result-primary'),
        btnResultSecondary: document.getElementById('btn-result-secondary'),
      };

      this._bannerTimer = null;
      this.bindGear();this._bindEvents();
      this._buildUpgradeButtons();
    }

    bindGear(){
      const el=id=>document.getElementById(id);
      el('mode').onclick=()=>{
        G.Storage.data.tap=!G.Storage.data.tap;
        G.Storage.save();this.game.input.reset();this.game.state.hero.target=null;
        this.syncAll(this.game.state);
      };
      el('codex').onclick=()=>this.overview(true);
      el('exchange').onclick=()=>G.Equipment.exchange(this.game);
      el('slots').onclick=()=>this.overview(false);
    }
    syncGear(s){
      const el=id=>document.getElementById(id),hp=G.Equipment.getStats(s).max;
      const text=(id,v)=>{if(el(id).textContent!==v)el(id).textContent=v;};
      text('life','主角 '+Math.ceil(s.hero.hp)+'/'+hp);
      el('life-fill').style.width=100*s.hero.hp/hp+'%';
      text('mode',G.Storage.data.tap?'轻触':'摇杆');
      const exchange=el('exchange'),value=s.fragments>=5?'兑换 '+s.fragments:s.fragments+'/5';
      if(exchange.textContent!==value)exchange.innerHTML='<img alt="碎片" src="'+G.Assets.manifest.icon_fragment+'">'+value;
      exchange.title='营地兑换 · 每件 5 碎片';
      el('exchange').disabled=s.fragments<5||G.World.zoneAt(s.hero.x)!=='camp'||!['day','night'].includes(s.phase);
      const b=s.bag;
      text('bag',b.wood+b.ore+b.embers?'背篓  木 +'+b.wood+'  矿 +'+b.ore+'  火 +'+b.embers:'背篓空 · 回营自动入库');
      text('touch-hint',G.Storage.data.tap?'轻触前往 · 停下自动采集':'按住拖动跑起来　松手采集');
      el('touch-hint').classList.toggle('ghost',!G.Storage.data.tap);
      el('dock-timer-fill').classList.toggle('urgent',s.phase==='day'&&s.dayTimer<=15);
      const signature=s.gear.join('');
      if(signature!==this.signature){
        this.signature=signature;
        el('slots').innerHTML=s.gear.map((r,i)=>'<button class="grade'+r+'" aria-label="'+G.CONFIG.EQUIPMENT[i][0]+'"><img src="'+G.Assets.manifest[G.CONFIG.EQUIPMENT[i][1]]+'"></button>').join('');
      }
    }
    sheet(title,body,actions){
      const m=document.getElementById('gear'),c=document.getElementById('gear-card');
      this.game.state.paused=true;this.game.input.reset();
      c.innerHTML='<h2>'+title+'</h2>'+body;
      for(const [name,cb] of actions){
        const b=document.createElement('button');b.textContent=name;
        b.className=c.querySelector('button')?'cta-secondary':'cta-primary';
        b.onclick=()=>{m.classList.add('hidden');this.game.state.paused=false;cb?.();this.syncAll(this.game.state);};
        c.appendChild(b);
      }
      m.classList.remove('hidden');
    }
    entry(i,r){
      const [name,key]=G.CONFIG.EQUIPMENT[i];
      return '<div class="entry grade'+r+'"><img src="'+G.Assets.manifest[key]+'"><div><b>'+name+'　'+
        (G.Equipment.grades[r-1]||'未收集')+'</b><p>'+(r?G.Equipment.describe(i,r):'探索远林宝箱解锁')+'</p></div></div>';
    }
    overview(codex){
      const s=this.game.state,gear=codex?G.Storage.data.codex:s.gear;
      const list=G.CONFIG.EQUIPMENT.map((d,i)=>this.entry(i,gear[i]||0)).join('');
      this.sheet(codex?'遗物图鉴 · 历史最高品质':'本局装备',list+'<p>集齐 5 枚碎片，在营地点顶部兑换。</p>',[['返回']]);
    }
    compare(item){
      const s=this.game.state,i=item.slot,r=item.rank,old=s.gear[i];
      const body='<p>当前装备</p>'+this.entry(i,old)+'<p>新发现</p>'+this.entry(i,r)+
        '<strong style="color:'+(r>old?'#256338':'#953824')+'">'+(r===old?'属性相同':r>old?'↑ 属性提升':'↓ 属性降低')+'</strong>';
      this.sheet('替换装备？',body,[['装备',()=>G.Equipment.receive(this.game,item,true)],['分解为 2 碎片',()=>{s.fragments+=2;}]]);
    }

    _bindEvents() {
      this.el.muteBtn.addEventListener('click', () => {
        const next = !G.Storage.data.muted;
        G.Storage.data.muted = next;
        G.Storage.save();
        G.Audio.setMuted(next);
        this.updateMuteButton();
      });

      this.el.btnStart.addEventListener('click', () => {
        G.Audio.init();
        G.Audio.upgrade();
        this.game.startNewRun();
      });

      this.el.btnOpenMeta.addEventListener('click', () => {
        G.Audio.init();
        this.openMetaModal();
      });

      this.el.btnCloseMeta.addEventListener('click', () => {
        this.el.metaModal.classList.add('hidden');
      });

      this.el.btnSkipDay.addEventListener('click', () => {
        if (this.game.state.phase === 'day') {
          this.game.startNightPhase();
        }
      });

      this.el.btnAdReroll.addEventListener('click', () => {
        if (this.game.state.phase !== 'dawn' || this.game.state.dawnRerolled) return;
        this.runSimulatedAd('刷新词条', () => {
          this.game.state.dawnRerolled = true;
          this.game.rollRogueChoices();
          this.renderRogueCards();
        });
      });

      this.el.btnAdTakeAll.addEventListener('click', () => {
        if (this.game.state.phase !== 'dawn') return;
        this.runSimulatedAd('三条全拿', () => {
          this.game.claimAllRogueCards();
        });
      });

      this.el.emergencyBtn.addEventListener('click', () => {
        if (this.game.state.phase !== 'night' || this.game.state.emergencyUsedTonight) return;
        this.runSimulatedAd('紧急火雨清屏', () => {
          this.game.triggerEmergencyFireRain();
        });
      });
    }

    _buildUpgradeButtons() {
      const order = ['cabin', 'tower', 'bonfire', 'axe'];
      this.el.upgradeGrid.innerHTML = '';
      this._upgradeEls = {};

      for (const key of order) {
        const def = G.CONFIG.UPGRADES[key];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'upgrade-tile';
        btn.dataset.upgrade = key;
        btn.innerHTML = `
          <div class="ut-top">
            <span class="ut-name">${def.name}</span>
            <span class="ut-lv" id="ut-lv-${key}">Lv.1</span>
          </div>
          <div class="ut-icon-wrap">
            <img class="ut-icon" id="ut-img-${key}" src="${UPGRADE_ICON_MAP[key](1)}" alt="${def.name}" />
          </div>
          <div class="ut-cost" id="ut-cost-${key}">木20</div>
        `;
        btn.addEventListener('click', () => {
          this.game.tryUpgrade(key);
        });
        this.el.upgradeGrid.appendChild(btn);
        this._upgradeEls[key] = {
          btn,
          lv: btn.querySelector(`#ut-lv-${key}`),
          img: btn.querySelector(`#ut-img-${key}`),
          cost: btn.querySelector(`#ut-cost-${key}`),
        };
      }
    }

    updateMuteButton() {
      const muted = G.Storage.data.muted;
      this.el.muteBtn.textContent = muted ? '🔇' : '🔊';
      this.el.muteBtn.setAttribute('aria-label', muted ? '开启音效' : '静音');
    }

    showBanner(text, subtext, tone) {
      const el = this.el.phaseBanner;
      el.className = `phase-banner show ${tone || ''}`;
      el.innerHTML = `<div class="pb-main">${text}</div>${subtext ? `<div class="pb-sub">${subtext}</div>` : ''}`;
      if (this._bannerTimer) clearTimeout(this._bannerTimer);
      this._bannerTimer = setTimeout(() => {
        el.classList.remove('show');
      }, 2100);
    }

    syncAll(state) {
      this.syncGear(state);
      this.updateMuteButton();

      // Title overlay visibility
      const isTitle = state.phase === 'title';
      this.el.titleOverlay.classList.toggle('hidden', !isTitle);
      if (isTitle) {
        const best = G.Storage.data.bestNight;
        this.el.titleBest.textContent = best > 0 ? `最高守夜：第 ${best} 夜` : '尚未踏入秋林';
        this.el.titleEmbers.textContent = `火种 ${G.Storage.data.embers}`;
      }

      // HUD phase text
      if (state.phase === 'title') {
        this.el.phaseBadge.textContent = '秋林营地 · 待命';
      } else if (state.phase === 'day') {
        this.el.phaseBadge.textContent = `第${state.night}天 · 白昼`;
      } else if (state.phase === 'night') {
        this.el.phaseBadge.textContent = state.bossActive ? `第${state.night}夜 · 血月王` : `第${state.night}夜 · 狼潮`;
      } else if (state.phase === 'dawn') {
        this.el.phaseBadge.textContent = `第${state.night}夜 · 黎明`;
      } else {
        this.el.phaseBadge.textContent = `第${state.night}夜`;
      }

      this.el.woodCount.textContent = Math.floor(state.wood-(state.rolling||0)*(state.deposit?.wood||0)/.42);
      this.el.oreCount.textContent = Math.floor(state.ore-(state.rolling||0)*(state.deposit?.ore||0)/.42);

      const hpPct = Math.max(0, Math.min(100, (state.cabinHp / state.cabinMaxHp) * 100));
      this.el.hpFill.style.width = `${hpPct}%`;
      this.el.hpText.textContent = `木屋 ${Math.ceil(state.cabinHp)}/${state.cabinMaxHp}`;

      // Touch hint on Day 1 before movement
      const showHint = state.phase === 'day' && state.night === 1 && !state.hasMovedOnce;
      this.el.touchHint.classList.toggle('hidden', !showHint);

      // Boss HP bar
      const boss = state.wolves.find((w) => w.kind === 'boss' && !w.dead);
      if (boss && state.phase === 'night') {
        this.el.bossBarWrap.classList.remove('hidden');
        this.el.bossName.textContent = '血月狼王';
        this.el.bossHpFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      } else {
        this.el.bossBarWrap.classList.add('hidden');
      }

      // Voluntary emergency fire rain button when cabin HP < 45% during night
      const showEmergency =
        state.phase === 'night' &&
        !state.emergencyUsedTonight &&
        state.cabinHp / state.cabinMaxHp <= 0.45;
      this.el.emergencyBtn.classList.toggle('hidden', !showEmergency);

      // Dock mode switch
      const isDawn = state.phase === 'dawn';
      this.el.dockCamp.classList.toggle('hidden', isDawn);
      this.el.dockRogue.classList.toggle('hidden', !isDawn);

      if (!isDawn) {
        this._syncCampDock(state);
      }
      if(this.phase!==state.phase){
        this.phase=state.phase;
        if(G.Assets.loaded)this.game._handleResize();
      }
    }

    _syncCampDock(state) {
      if (state.phase === 'title') {
        this.el.dockStatusText.textContent = '松手采集 · 回营入库 · 守住七夜';
        this.el.dockTimerBar.style.width = '100%';
        this.el.btnSkipDay.classList.add('hidden');
      } else if (state.phase === 'day') {
        const left = Math.max(0, Math.ceil(state.dayTimer));
        this.el.dockStatusText.textContent = `白昼采集 · ${left}s 后入夜`;
        this.el.dockTimerBar.style.width = `${Math.max(0, (state.dayTimer / state.duration) * 100)}%`;
        this.el.btnSkipDay.classList.remove('hidden');
      } else if (state.phase === 'night') {
        const alive = state.wolves.filter((w) => !w.dead).length;
        const remain = alive + state.wolvesToSpawn;
        this.el.dockStatusText.textContent = `狼潮来袭 · 剩余 ${remain} 只恶狼`;
        const total = Math.max(1, state.waveTotal);
        this.el.dockTimerBar.style.width = `${Math.min(100, Math.max(4, (remain / total) * 100))}%`;
        this.el.btnSkipDay.classList.add('hidden');
      } else {
        this.el.btnSkipDay.classList.add('hidden');
      }

      // Sync 4 upgrade tiles
      for (const key of Object.keys(this._upgradeEls)) {
        const def = G.CONFIG.UPGRADES[key];
        const lv = state.levels[key];
        const refs = this._upgradeEls[key];
        const isMax = lv >= def.maxLevel;
        refs.lv.textContent = lv === 0 ? '未建造' : isMax ? `Lv.${lv} 满` : `Lv.${lv}`;
        const nextImg = UPGRADE_ICON_MAP[key](Math.max(1, lv));
        if (refs.img.getAttribute('src') !== nextImg) {
          refs.img.setAttribute('src', nextImg);
        }

        if (isMax) {
          refs.cost.textContent = '已满级';
          refs.btn.classList.remove('can-afford');
          refs.btn.classList.add('is-max');
          refs.btn.disabled = true;
        } else {
          const cost = def.costs[lv];
          const canAfford = state.phase !== 'title' && state.wood >= cost.wood && state.ore >= cost.ore;
          const parts = [];
          if (cost.wood > 0) parts.push(`木${cost.wood}`);
          if (cost.ore > 0) parts.push(`矿${cost.ore}`);
          refs.cost.textContent = parts.join(' ');
          refs.btn.classList.toggle('can-afford', canAfford);
          refs.btn.classList.remove('is-max');
          refs.btn.disabled = !canAfford;
        }
      }
    }

    renderRogueCards() {
      const state = this.game.state;
      const choices = state.rogueChoices;
      this.el.rogueSubtitle.textContent = `成功守住第 ${state.night} 夜 · 选择 1 张黎明强化`;
      this.el.rogueCards.innerHTML = '';

      choices.forEach((card, idx) => {
        const curStars = state.cards[card.id] || 0;
        const nextStars = Math.min(card.maxStars, curStars + 1);
        const starsHtml = Array.from({ length: card.maxStars }, (_, i) => {
          const filled = i < nextStars;
          const isNew = i === curStars;
          return `<span class="rc-star ${filled ? 'filled' : ''} ${isNew ? 'pulse' : ''}">★</span>`;
        }).join('');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `rogue-card ${idx === 0 ? 'featured' : ''}`;
        btn.dataset.cardId = card.id;
        btn.innerHTML = `
          <div class="rc-corner tl"></div>
          <div class="rc-corner tr"></div>
          <div class="rc-corner bl"></div>
          <div class="rc-corner br"></div>
          <div class="rc-icon-box">
            <img src="assets/${card.icon}.png" alt="${card.name}" class="rc-icon" />
          </div>
          <div class="rc-divider"></div>
          <div class="rc-stars">${starsHtml}</div>
          <div class="rc-title">${card.name}</div>
          <div class="rc-desc">${card.shortDesc}</div>
        `;
        btn.addEventListener('click', () => {
          this.game.selectRogueCard(card.id);
        });
        this.el.rogueCards.appendChild(btn);
      });

      this.el.btnAdReroll.disabled = state.dawnRerolled;
      this.el.btnAdReroll.textContent = state.dawnRerolled ? '已刷新' : '刷新词条 · 模拟激励';
      this.el.btnAdTakeAll.disabled = false;
      this.el.btnAdTakeAll.textContent = '三条全拿 · 模拟激励';
    }

    openMetaModal() {
      this.el.metaModal.classList.remove('hidden');
      this._renderMetaList();
    }

    _renderMetaList() {
      const data = G.Storage.data;
      this.el.metaEmbers.textContent = data.embers;
      this.el.metaList.innerHTML = '';

      for (const def of G.CONFIG.META_UPGRADES) {
        const lv = data.meta[def.id] || 0;
        const cost = G.Storage.getMetaCost(def);
        const canBuy = cost !== null && data.embers >= cost;
        const row = document.createElement('div');
        row.className = 'meta-row';
        row.innerHTML = `
          <div class="meta-info">
            <div class="meta-name">${def.name} <span class="meta-lv">Lv.${lv}/${def.maxLevel}</span></div>
            <div class="meta-eff">${def.effectText(lv)}</div>
          </div>
          <button type="button" class="meta-buy-btn" ${canBuy ? '' : 'disabled'}>
            ${cost === null ? '已满级' : `火种 ${cost}`}
          </button>
        `;
        const buyBtn = row.querySelector('.meta-buy-btn');
        buyBtn.addEventListener('click', () => {
          if (G.Storage.buyMeta(def.id)) {
            G.Audio.upgrade();
            this._renderMetaList();
            this.syncAll(this.game.state);
          }
        });
        this.el.metaList.appendChild(row);
      }
    }

    runSimulatedAd(label, onReward) {
      if (this._adRunning) return;
      this._adRunning = true;
      this.game.state.paused = true;
      this.el.adTitle.textContent = `激励演示：${label}`;
      this.el.adTimer.textContent = '1.5s 后发放奖励（可接 TapTap 激励视频）';
      this.el.adProgressFill.style.width = '0%';
      this.el.adModal.classList.remove('hidden');

      const totalMs = 1500;
      const start = performance.now();
      const tick = (now) => {
        const elapsed = now - start;
        const pct = Math.min(100, (elapsed / totalMs) * 100);
        const remain = Math.max(0, (totalMs - elapsed) / 1000).toFixed(1);
        this.el.adProgressFill.style.width = `${pct}%`;
        this.el.adTimer.textContent = `${remain}s 后发放奖励（模拟激励位）`;
        if (elapsed < totalMs) {
          requestAnimationFrame(tick);
        } else {
          this.el.adModal.classList.add('hidden');
          this._adRunning = false;
          this.game.state.paused = false;
          G.Audio.cardPick();
          if (typeof onReward === 'function') onReward();
        }
      };
      requestAnimationFrame(tick);
    }

    showResultModal(opts) {
      this.el.resultBadge.textContent = opts.badge;
      this.el.resultTitle.textContent = opts.title;
      this.el.resultDesc.textContent = opts.desc;
      this.el.resultStats.innerHTML = `
        <div class="rs-chip"><span>守夜进度</span><strong>第 ${opts.night} 夜</strong></div>
        <div class="rs-chip"><span>击退恶狼</span><strong>${opts.wolves} 只</strong></div>
        <div class="rs-chip"><span>获得火种</span><strong>+${opts.embers}</strong></div>
      `;
      this.el.btnResultPrimary.textContent = opts.primaryText;
      this.el.btnResultPrimary.onclick = () => {
        this.el.resultModal.classList.add('hidden');
        opts.onPrimary();
      };
      this.el.btnResultSecondary.textContent = opts.secondaryText;
      this.el.btnResultSecondary.onclick = () => {
        this.el.resultModal.classList.add('hidden');
        opts.onSecondary();
      };
      this.el.resultModal.classList.remove('hidden');
    }
  }

  G.UI = UIController;
})();
