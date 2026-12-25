(function () {
  'use strict';
  const G = (window.BonfireGame = window.BonfireGame || {});
  class BonfireGameEngine {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new G.Renderer(this.canvas);
      this.ui = new G.UI(this);
      this.input=new G.Input(this);this.renderer.input=this.input;
      this.observer=new ResizeObserver(()=>this._handleResize());
      this.lastTime = 0;
      this._uiSyncAccum = 0;
      G.Storage.load();
      G.Audio.setMuted(G.Storage.data.muted);
      this.state = this._createBaseState('title');
      this._setupCampResources();
      this.observer.observe(this.canvas.parentNode); G.Debug.attach(this);
      this._handleResize();
      window.addEventListener('resize', () => this._handleResize());
    }
    _createBaseState(phase) {
      const meta = G.Storage.data.meta;
      const baseMaxHp = G.CONFIG.UPGRADES.cabin.maxHpByLevel[0] + (meta.cedar_armor || 0) * 28;
      const startWood = 18 + (meta.start_supply || 0) * 14;
      const startOre = 4 + (meta.start_supply || 0) * 4;
      const state = {
        phase, // 'title' | 'day' | 'night' | 'dawn' | 'gameover' | 'victory_pause'
        paused: false,
        elapsed: 0,
        night: 1,
        dayTimer: G.CONFIG.DAY_DURATION,
        nightFactor: phase === 'night' ? 1 : 0,
        targetNightFactor: phase === 'night' ? 1 : 0,
        wood: startWood,
        ore: startOre,
        runEmbers: 0,
        wolvesKilled: 0,
        cabinHp: baseMaxHp,
        cabinMaxHp: baseMaxHp,
        cabinHitTimer: 0,
        levels: {
          cabin: 1,
          tower: 0,
          bonfire: 1,
          axe: 1,
        },
        cards: {
          flame_tower: 0,
          double_chop: 0,
          bonfire_burn: 0,
          whirl_axe: 0,
          thorn_fence: 0,
          ore_crit: 0,
          warm_soup: 0,
          arrow_rain: 0,
        },
        hero: {
          x: G.CONFIG.CAMP_X, hp:100, iframe:0, faint:0, swings:0,
          vx: 0,
          facing: 1,
          swingCd: 0,
          attackAnim: 0,
        },
        cameraX: G.CONFIG.CAMP_X - 195,
        hasMovedOnce: false,
        hitstopTimer: 0,
        shakeTimer: 0,
        shakePower: 0,
        resources: [],
        wolves: [],
        arrows: [],
        meteors: [],
        loots: [],
        particles: [],
        floatTexts: [],
        waveTotal: 0,
        wolvesToSpawn: 0,
        spawnTimer: 0,
        waveCfg: null,
        bossSpawned: false,
        bossActive: false,
        towerCd: 0,
        chimneyTimer: 0,
        emberSparkTimer: 0,
        emergencyUsedTonight: false,
        endlessUnlocked: false,
        rogueChoices: [],
        dawnRerolled: false,
        getBonfireRadius() {
          const base = G.CONFIG.UPGRADES.bonfire.radiusByLevel[this.levels.bonfire - 1] || 150;
          return base + this.cards.bonfire_burn * 36;
        },
      };
      return state;
    }
    _setupCampResources(){
      const s=this.state;
      s.run=G.Storage.data.totalRuns+1;
      s.gear=[0,0,0,0];s.fragments=0;s.bag={wood:0,ore:0,embers:0};s.baskets=[];
      G.World.build(s);
    }
    _handleResize(){
      const r=this.renderer,old=r.width;
      r.resize();
      if(!this.state.cam||old!==r.width)G.Camera.reset(this.state,r.width);
      if(G.Assets.loaded)r.render(this.state,0);
    }
    async boot() {
      await G.Assets.loadAll();this._setupCampResources();document.getElementById("btn-start").disabled=false;
      this._handleResize();
      this.ui.syncAll(this.state);
      this.lastTime = performance.now();
      const loop = (now) => {
        const rawDt = (now - this.lastTime) / 1000;
        this.lastTime = now;
        const dt = Math.min(0.05, Math.max(0.001, rawDt));
        if(!G.Assets.failed.size)this.update(dt);
        this.renderer.render(this.state, dt);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    startNewRun() {
      this.state = this._createBaseState('day');
      this._setupCampResources();
      this._handleResize();
      this.ui.syncAll(this.state);
      this.ui.showBanner('第 1 天 · 秋林白昼', `宝箱在${this.state.chests[0].x>2100?'右':'左'}侧迷雾石碑后`, 'day');
    }
    returnToTitle() {
      this.state = this._createBaseState('title');
      this._setupCampResources();
      this._handleResize();
      this.ui.syncAll(this.state);
    }
    startNightPhase() {
      const s = this.state;
      if (s.phase !== 'day') return;
      if(s.night===2&&!s.gear.some(Boolean)&&!s.loots.some(d=>d.amount.rank))G.Equipment.receive(this,G.Equipment.roll());
      s.phase = 'night';
      s.targetNightFactor = 1;
      s.waveCfg = G.CONFIG.getWaveConfig(s.night);
      s.monsters=[];s.hero.anchor=s.hero.gather=null;
      s.waveCfg.total-=s.scouts;
      s.waveTotal = s.waveCfg.total + (s.waveCfg.boss ? 1 : 0);
      s.wolvesToSpawn = s.waveCfg.total;
      s.spawnTimer = 0.7;
      s.bossSpawned = false;
      s.bossActive = false;
      s.emergencyUsedTonight = false;
      G.Audio.nightFall();
      this.ui.syncAll(s);
      this.ui.showBanner(
        `第 ${s.night} 夜 · ${s.waveCfg.title}`,
        s.scouts ? '今夜狼群 −'+s.scouts : s.waveCfg.boss ? '血月降临！守住木屋并击败狼王！' : '恶狼自秋林两侧袭来！',
        'night'
      );
    }
    _enterDawnPhase() {
      const s = this.state;
      const clearedNight = s.night;
      const nightEmbers = 8 + clearedNight * 4 + (s.waveCfg && s.waveCfg.boss ? 25 : 0);
      s.runEmbers += nightEmbers;
      G.Storage.addEmbers(nightEmbers);
      if (clearedNight > G.Storage.data.bestNight) {
        G.Storage.data.bestNight = clearedNight;
        G.Storage.save();
      }
      const healRatio = 0.1 + s.cards.warm_soup * 0.2;
      const healed = Math.round(s.cabinMaxHp * healRatio);
      s.cabinHp = Math.min(s.cabinMaxHp, s.cabinHp + healed);
      s.wolves = [];
      s.arrows = [];
      s.bossActive = false;
      s.targetNightFactor = 0.25;
      G.Audio.dawnChime();
      if (clearedNight === G.CONFIG.MAX_STORY_NIGHT && !s.endlessUnlocked) {
        s.phase = 'victory_pause';
        s.endlessUnlocked = true;
        const bonusEmbers = 50;
        s.runEmbers += bonusEmbers;
        G.Storage.addEmbers(bonusEmbers);
        G.Storage.recordRun(clearedNight, s.wolvesKilled);
        this.ui.syncAll(s);
        this.ui.showResultModal({
          badge: '七夜全通 · 营地长明',
          title: '击退血月狼王！',
          desc: '你守住了秋林木屋与七夜篝火，额外赢得 50 枚火种！可继续挑战无尽守夜，或回营地永久强化。',
          night: clearedNight,
          wolves: s.wolvesKilled,
          embers: s.runEmbers,
          primaryText: '进入无尽守夜',
          secondaryText: '返回火种营地',
          onPrimary: () => {
            this._openDawnSelection();
          },
          onSecondary: () => {
            this.returnToTitle();
            this.ui.openMetaModal();
          },
        });
        return;
      }
      this._openDawnSelection();
    }
    _openDawnSelection() {
      const s = this.state;
      s.phase = 'dawn';
      s.dawnRerolled = false;
      this.rollRogueChoices();
      this.ui.renderRogueCards();
      this.ui.syncAll(s);
    }
    rollRogueChoices() {
      const s = this.state;
      const pool = G.CONFIG.ROGUE_CARDS.filter((c) => (s.cards[c.id] || 0) < c.maxStars);
      const source = pool.length >= 3 ? pool.slice() : G.CONFIG.ROGUE_CARDS.slice();
      for (let i = source.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = source[i];
        source[i] = source[j];
        source[j] = tmp;
      }
      s.rogueChoices = source.slice(0, 3);
    }
    _applyCardEffect(cardId) {
      const s = this.state;
      const def = G.CONFIG.ROGUE_CARDS.find((c) => c.id === cardId);
      if (!def) return;
      s.cards[cardId] = Math.min(def.maxStars, (s.cards[cardId] || 0) + 1);
      if ((cardId === 'flame_tower' || cardId === 'arrow_rain') && s.levels.tower === 0) {
        s.levels.tower = 1;
      }
      if (cardId === 'warm_soup') {
        s.cabinMaxHp += 30;
        s.cabinHp = Math.min(s.cabinMaxHp, s.cabinHp + Math.round(s.cabinMaxHp * 0.35));
      }
    }
    selectRogueCard(cardId) {
      const s = this.state;
      if (s.phase !== 'dawn') return;
      this._applyCardEffect(cardId);
      G.Audio.cardPick();
      this._advanceToNextDay();
    }
    claimAllRogueCards() {
      const s = this.state;
      if (s.phase !== 'dawn') return;
      for (const c of s.rogueChoices) {
        this._applyCardEffect(c.id);
      }
      this._advanceToNextDay();
    }
    _advanceToNextDay() {
      const s = this.state;
      s.night += 1;
      s.phase = 'day';
      s.dayTimer = G.CONFIG.DAY_DURATION;
      s.targetNightFactor = 0;
      s.baskets=[];this.input.reset();G.World.build(s);
      this.ui.syncAll(s);
      this.ui.showBanner(`第 ${s.night} 天 · 黎明秋林`, '白桦与金矿已再生，抓紧升级营地', 'day');
    }
    tryUpgrade(key) {
      const s = this.state;
      if (s.phase !== 'day' && s.phase !== 'night') return false;
      const def = G.CONFIG.UPGRADES[key];
      const lv = s.levels[key];
      if (!def || lv >= def.maxLevel) return false;
      const cost = def.costs[lv];
      if (!cost || s.wood < cost.wood || s.ore < cost.ore) return false;
      s.wood -= cost.wood;
      s.ore -= cost.ore;
      s.levels[key] = lv + 1;
      const groundY = 0;
      if (key === 'cabin') {
        const metaBonus = (G.Storage.data.meta.cedar_armor || 0) * 28 + s.cards.warm_soup * 30;
        const newMax = def.maxHpByLevel[s.levels.cabin - 1] + metaBonus;
        const diff = Math.max(0, newMax - s.cabinMaxHp);
        s.cabinMaxHp = newMax;
        s.cabinHp = Math.min(s.cabinMaxHp, s.cabinHp + diff + Math.round(s.cabinMaxHp * 0.4));
        this._spawnUpgradeBurst(G.CONFIG.CABIN_X, groundY - 55, '木屋升级!');
      } else if (key === 'tower') {
        this._spawnUpgradeBurst(G.CONFIG.TOWER_X, groundY - 70, lv === 0 ? '箭塔落成!' : '箭塔强化!');
      } else if (key === 'bonfire') {
        this._spawnUpgradeBurst(G.CONFIG.BONFIRE_X, groundY - 30, '篝火炽燃!');
      } else if (key === 'axe') {
        this._spawnUpgradeBurst(s.hero.x, groundY - 45, '战斧锻造!');
      }
      G.Audio.upgrade();
      this.ui.syncAll(s);
      return true;
    }
    _spawnUpgradeBurst(x, y, label) {
      const s = this.state;
      s.floatTexts.push(G.Entities.createFloatText(x, y - 20, label, '#ffd66b', 1.15));
      for (let i = 0; i < 14; i++) {
        const ang = (Math.PI * 2 * i) / 14;
        s.particles.push(
          G.Entities.createParticle({
            x,
            y,
            vx: Math.cos(ang) * (55 + Math.random() * 65),
            vy: Math.sin(ang) * (45 + Math.random() * 55) - 35,
            size: 5,
            color: i % 2 === 0 ? '#ffd166' : '#f48636',
            life: 0.55,
            gravity: 120,
            shape: 'spark',
          })
        );
      }
    }
    triggerEmergencyFireRain() {
      const s = this.state;
      if (s.phase !== 'night') return;
      s.emergencyUsedTonight = true;
      G.Audio.fireRain();
      this._triggerShake(7, 0.25);
      const heal = Math.round(s.cabinMaxHp * 0.25);
      s.cabinHp = Math.min(s.cabinMaxHp, s.cabinHp + heal);
      const groundY = 0;
      s.floatTexts.push(G.Entities.createFloatText(G.CONFIG.CABIN_X, groundY - 95, `火雨护营 +${heal}`, '#ffcf66', 1.2));
      for (let i = 0; i < 12; i++) {
        const targetX = G.CONFIG.CAMP_X - 420 + i * 76 + (Math.random() - 0.5) * 35;
        s.meteors.push({
          x: targetX - 140,
          y: -this.renderer.getGroundY()-60 - i * 32,
          vx: 260,
          vy: 620,
          targetY: groundY - 6,
        });
      }
      for (const w of s.wolves) {
        if (w.dead) continue;
        const dmg = w.kind === 'boss' ? Math.round(w.maxHp * 0.35) : w.maxHp + 40;
        this._damageWolf(w, dmg, true, 0);
        w.burnTimer = Math.max(w.burnTimer, 5);
        w.burnDps = Math.max(w.burnDps, 22);
      }
      this.ui.syncAll(s);
    }
    _triggerDefeat() {
      const s = this.state;
      s.phase = 'gameover';
      const survived = Math.max(0, s.night - 1);
      G.Storage.recordRun(survived, s.wolvesKilled);
      this.ui.syncAll(s);
      this.ui.showResultModal({
        badge: '篝火熄灭 · 营地失守',
        title: `止步第 ${s.night} 夜`,
        desc: '已保留本局收集的全部火种，前往火种营地永久强化后再战秋林！',
        night: s.night,
        wolves: s.wolvesKilled,
        embers: s.runEmbers,
        primaryText: '再守一局',
        secondaryText: '强化火种',
        onPrimary: () => this.startNewRun(),
        onSecondary: () => {
          this.returnToTitle();
          this.ui.openMetaModal();
        },
      });
    }
    _triggerShake(power, dur) {
      this.state.shakePower = Math.max(this.state.shakePower, power);
      this.state.shakeTimer = Math.max(this.state.shakeTimer, dur || 0.2);
    }
    update(dt) {
      const s = this.state;
      if (s.paused) return;
      s.elapsed += dt;
      s.nightFactor += (s.targetNightFactor - s.nightFactor) * Math.min(1, dt * 2.2);
      if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);
      if (s.cabinHitTimer > 0) s.cabinHitTimer = Math.max(0, s.cabinHitTimer - dt);
      this._updateCampParticles(dt);
      this._updateParticlesAndText(dt);
      if (s.phase === 'title' || s.phase === 'dawn' || s.phase === 'gameover' || s.phase === 'victory_pause') {
        const desiredCam = Math.max(0, Math.min(G.CONFIG.WORLD_WIDTH - this.renderer.width, G.CONFIG.CAMP_X - this.renderer.width * 0.5));
        s.cameraX += (desiredCam - s.cameraX) * Math.min(1, dt * 4);
        return;
      }
      if (s.hitstopTimer > 0) {
        s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
        return;
      }
      this._updateHeroHp(dt);
      if(!s.hero.faint){
        this._updateHeroMove(dt);
        this._updateHeroAct(dt);
      }
      G.Camera.tick(s,this.renderer.width,dt);
      G.Equipment.update(this,dt);
      if(s.paused)return;
      s.rolling=Math.max(0,(s.rolling||0)-dt);
      this._updateMeteors(dt);
      if (s.phase === 'day') {
        G.Monsters.update(this,dt);
        s.dayTimer -= dt;
        if(s.dayTimer<=15&&!s.warned){
          s.warned=true;G.Audio.horn();this.ui.showBanner('还有 15 秒入夜','回营入库 · 夜寒每秒扣 3 生命','night');
        }
        const healRate = G.CONFIG.UPGRADES.bonfire.healByLevel[s.levels.bonfire - 1] || 1.2;
        s.cabinHp = Math.min(s.cabinMaxHp, s.cabinHp + healRate * 0.6 * dt);
        if (s.dayTimer <= 0) {
          this.startNightPhase();
        }
      } else if (s.phase === 'night') {
        this._updateNightWave(dt);
        this._updateTower(dt);
        this._updateArrows(dt);
        this._updateWolves(dt);
      }
      this._uiSyncAccum += dt;
      if (this._uiSyncAccum >= 0.08) {
        this._uiSyncAccum = 0;
        this.ui.syncAll(s);
      }
    }
    say(x,text,dy=-96,color='#ffe692'){
      this.state.floatTexts.push(G.Entities.createFloatText(x,dy,text,color,1));
    }
    dust(x){
      this.state.particles.push(G.Entities.createParticle({x,y:-4,vx:Math.random()*30-15,vy:-35,
        gravity:35,shape:'smoke',life:.34,size:8,color:'#e9bd83'}));
    }
    hurt(dmg,m){
      const s=this.state,h=s.hero,stats=G.Equipment.getStats(s);
      if(h.iframe>0||h.faint)return;
      h.iframe=G.CONFIG.HERO.IFRAME;h.hp=Math.max(0,h.hp-Math.round(dmg*(1-stats.resist)));
      h.knock=m.facing*90;h.target=h.anchor=null;this._triggerShake(4,.14);
      this.say(h.x,'−'+Math.round(dmg*(1-stats.resist))+' 生命',-110,'#ff9576');
      if(s.gear[1]===3){h.reflect=1;G.Monsters.damage(this,m,15);}
    }
    _updateHeroHp(dt){
      const s=this.state,h=s.hero,K=G.CONFIG.HERO,stats=G.Equipment.getStats(s);
      h.iframe=Math.max(0,h.iframe-dt);h.reflect=Math.max(0,(h.reflect||0)-dt);
      if(h.faint){
        h.faint=Math.max(0,h.faint-dt);
        if(!h.faint){
          h.x=G.CONFIG.CAMP_X;h.hp=stats.max/2;h.iframe=.5;
          G.Camera.reset(s,this.renderer.width);
          this.ui.showBanner('在篝火旁醒来','回到原处可找回遗落背篓');
        }
        return;
      }
      const warm=Math.abs(h.x-G.CONFIG.BONFIRE_X)<=s.getBonfireRadius();
      if(s.phase==='night'&&G.World.zoneAt(h.x)!=='camp'&&!warm){
        h.hp-=3*dt;
        if(!s.chilled){s.chilled=true;this.say(h.x,'夜寒 · 每秒 −3');}
      }else s.chilled=false;
      if(h.hp<=0){
        const contents={};
        for(const k in s.bag){contents[k]=Math.floor(s.bag[k]/2);s.bag[k]-=contents[k];}
        if(Object.values(contents).some(Boolean))s.baskets.push({x:h.x,contents});
        Object.assign(h,{hp:0,faint:.6,vx:0,knock:0,target:null,anchor:null,gather:null});
        this.input.reset();return;
      }
      if(warm)h.hp=Math.min(stats.max,h.hp+K.CAMP_HEAL[s.levels.bonfire-1]*stats.heal*dt);
      s.baskets=s.baskets.filter(b=>{
        if(Math.abs(b.x-h.x)>42)return true;
        for(const k in b.contents)s.bag[k]+=b.contents[k];
        this.say(h.x,'找回背篓');return false;
      });
      if(G.World.zoneAt(h.x)==='camp'&&Object.values(s.bag).some(Boolean)){
        s.wood+=s.bag.wood;s.ore+=s.bag.ore;s.runEmbers+=s.bag.embers;
        G.Storage.addEmbers(s.bag.embers);
        this.say(h.x,'已入库  木 '+s.bag.wood+'  矿 '+s.bag.ore+'  火 '+s.bag.embers);
        s.deposit=s.bag;s.bag={wood:0,ore:0,embers:0};G.Audio.deposit();s.rolling=.42;
      }
    }
    _updateHeroMove(dt){
      const s=this.state,h=s.hero,stats=G.Equipment.getStats(s);
      let axis=this.input.getAxis(dt);
      const tap=this.input.consumeTap();
      if(tap!==null){
        const item=[...s.chests.filter(c=>!c.open),...s.monsters.filter(m=>!m.dead),...s.resources.filter(r=>!r.hidden&&!r.depleted)]
          .find(c=>Math.abs(tap-c.x)<44);
        h.target=item?item.x+Math.sign(h.x-item.x)*55:tap;
      }
      if(axis)h.target=null;
      if(h.target!=null){
        const diff=h.target-h.x;
        if(Math.abs(diff)<=9)h.target=null;
        else axis=Math.sign(diff);
      }
      h.turn=Math.max(0,(h.turn||0)-dt);
      const speed=G.CONFIG.HERO.SPEED*stats.speed*(s.phase==='day'?1+s.cards.double_chop*.14:1);
      if(h.knock){
        const shift=Math.sign(h.knock)*Math.min(Math.abs(h.knock),600*dt);
        h.x+=shift;h.knock-=shift;h.vx=0;
      }else if(axis){
        h.anchor=h.gather=null;
        if(Math.sign(axis)!==h.facing)h.turn=.06;
        h.facing=Math.sign(axis);h.vx=axis*speed;h.brake=Math.abs(h.vx)/.08;
      }else if(h.vx){
        h.vx=Math.sign(h.vx)*Math.max(0,Math.abs(h.vx)-h.brake*dt);
        if(!h.vx)this.dust(h.x);
      }
      h.x=Math.min(4098,Math.max(102,h.x+h.vx*dt));
      if(h.vx){
        h.stride=(h.stride||0)+dt;
        if((h.dust=(h.dust||0)-dt)<=0){h.dust=.12;this.dust(h.x-h.facing*13);}
        if((h.step=(h.step||0)-dt)<=0){h.step=.25;G.Audio.step(h.left=!h.left);}
      }
    }
    _updateHeroAct(dt){
      const s=this.state,h=s.hero;
      h.swingCd-=dt;h.attackAnim=Math.max(0,h.attackAnim-dt);
      const dist=o=>Math.abs(o.x-h.x),sort=(a,b)=>dist(a)-dist(b);
      const foes=(s.phase==='day'?s.monsters:s.wolves)
        .filter(m=>!m.dead&&dist(m)<=76+s.cards.whirl_axe*22).sort(sort);
      if(foes.length){
        h.anchor=h.gather=null;
        if(h.swingCd<=0){h.facing=foes[0].x>=h.x?1:-1;this._performAxeSlash(foes);}
        return;
      }
      if(s.monsters.some(m=>!m.dead&&['windup','attack','alert'].includes(m.mode))){
        h.gather=h.anchor=null;return;
      }
      if(h.vx||h.knock||s.phase!=='day'||s.chests.some(c=>!c.open&&dist(c)<=80))return;
      if(!h.anchor){
        const r=s.resources.filter(r=>!r.hidden&&!r.depleted&&dist(r)<=G.CONFIG.HERO.GATHER_RANGE).sort(sort)[0];
        if(!r)return;
        const side=Math.sign(h.x-r.x)||-h.facing;
        h.anchor={r,x:r.x+side*r.standOffset,time:.15};
      }
      const a=h.anchor;
      h.x+=(a.x-h.x)*Math.min(1,dt/Math.max(.0001,a.time));a.time-=dt;
      h.facing=Math.sign(a.r.x-h.x);
      if(a.time>0)return;
      h.x=a.x;h.gather=a.r;
      if(h.swingCd<=0)this._performGatherHit(a.r);
      if(a.r.depleted){h.anchor=h.gather=null;G.World.reveal(s);}
    }
    _performGatherHit(res) {
      const s = this.state;
      const hero = s.hero;
      const groundY = 0;
      const speedBonus = 1 + s.cards.double_chop * 0.14;
      hero.swingCd = G.CONFIG.HERO.BASE_SWING_CD / speedBonus;
      hero.attackAnim = 0.22;hero.swings++;
      const stats=G.Equipment.getStats(s);
      const axeBonus = G.CONFIG.UPGRADES.axe.gatherBonus[s.levels.axe - 1] || 0;
      const hitPower = s.levels.axe >= 3 ? 2 : 1;
      res.hp -= hitPower;
      res.shakeTimer = 0.22;
      if (res.type === 'tree') {
        G.Audio.chopWood();
        const mult = 1 + s.cards.double_chop * 0.45;
        const woodGain = Math.round((res.yieldPerHit + axeBonus * 0.5 + stats.gather) * mult*(res.rich?2:1));
        s.bag.wood += woodGain;
        s.floatTexts.push(G.Entities.createFloatText(res.x, groundY - 82, `+${woodGain} 木`, '#f7d084', 1));
        this._spawnWoodParticles(res.x, groundY - 45, 7);
      } else {
        G.Audio.mineOre();
        const mult = 1 + s.cards.ore_crit * 0.6;
        const oreGain = Math.round((res.yieldPerHit + axeBonus * 0.35 + stats.gather) * mult*(res.rich?2.5:1));
        s.bag.ore += oreGain;
        s.floatTexts.push(G.Entities.createFloatText(res.x, groundY - 56, `+${oreGain} 矿`, '#ffcf5c', 1));
        this._spawnOreParticles(res.x, groundY - 26, 7);
      }
      if (res.hp <= 0) {
        res.depleted = true;
        this._triggerShake(3.2, 0.12);
        const bonusMult =
          res.type === 'tree'
            ? 1 + s.cards.double_chop * 0.45
            : 1 + s.cards.ore_crit * 0.6;
        const finalAmt = Math.round((res.yieldFinal + axeBonus) * bonusMult*(res.rich?(res.type==="ore"?2.5:2):1));
        const dropCount = 3;
        const each = Math.floor(finalAmt / dropCount);
        for (let i = 0; i < dropCount; i++) {
          s.loots.push(G.Entities.createDrop(res.type === 'tree' ? 'wood' : 'ore', res.x, groundY - 28, each+(i<finalAmt%dropCount?1:0)));
        }
        if (res.type === 'tree') {
          this._spawnWoodParticles(res.x, groundY - 75, 16);
        } else {
          this._spawnOreParticles(res.x, groundY - 30, 14);
        }
      }
      this.ui.syncAll(s);
    }
    _performAxeSlash(nearbyWolves) {
      const s = this.state;
      const hero = s.hero;
      const groundY = 0;
      hero.swingCd = Math.max(0.32, G.CONFIG.HERO.BASE_SWING_CD - s.levels.axe * 0.04);
      hero.attackAnim = 0.22;hero.swings++;
      const stats=G.Equipment.getStats(s);
      const axeMult = G.CONFIG.UPGRADES.axe.dmgMult[s.levels.axe - 1] || 1;
      const metaMult = 1 + (G.Storage.data.meta.ember_axe || 0) * 0.15;
      const whirlMult = 1 + s.cards.whirl_axe * 0.25;
      const critChance = 0.1 + s.cards.ore_crit * 0.22;
      const isCrit = Math.random() < critChance || (s.gear[0]===3 && hero.swings%4===0);
      const dmg = Math.round(G.CONFIG.HERO.BASE_AXE_DMG * stats.axe * axeMult * metaMult * whirlMult * (isCrit ? 1.8 : 1));
      const maxTargets = 1 + s.cards.whirl_axe * 2;
      const knock = 155 + s.cards.whirl_axe * 48;
      G.Audio.axeSlash(isCrit);
      const targets = nearbyWolves.slice(0, maxTargets);
      let scoredKill = false;
      for (const w of targets) {
        const dir = w.x >= hero.x ? 1 : -1;
        if(Math.random()<stats.ignite){w.burnTimer=3;w.burnDps=Math.max(8,w.burnDps||0);w.tick=1;}
        const killed = w.dayMob ? G.Monsters.damage(this,w,dmg) : this._damageWolf(w, dmg, isCrit, dir * knock);
        if (killed) scoredKill = true;
      }
      for (let i = 0; i < (isCrit ? 12 : 7); i++) {
        s.particles.push(
          G.Entities.createParticle({
            x: hero.x + hero.facing * 36,
            y: groundY - 26 + (Math.random() - 0.5) * 16,
            vx: hero.facing * (70 + Math.random() * 140),
            vy: -40 - Math.random() * 90,
            size: isCrit ? 6 : 4.5,
            color: i % 2 === 0 ? '#ffe07a' : '#f47b2a',
            life: 0.28 + Math.random() * 0.18,
            gravity: 220,
            shape: 'spark',
          })
        );
      }
      s.hitstopTimer=.04;
      if (isCrit || scoredKill) {
        s.hitstopTimer = 0.042;
        this._triggerShake(isCrit ? 4.8 : 3.2, 0.14);
      }
    }
  }
  for(const cls of [G.Wave,G.Effects]){
    for(const k of Object.getOwnPropertyNames(cls.prototype)){
      if(k!=='constructor')BonfireGameEngine.prototype[k]=cls.prototype[k];
    }
  }
  window.addEventListener('DOMContentLoaded', () => {
    const engine = new BonfireGameEngine();
    G.instance = engine;
    engine.boot();
  });
})();