(function(G){
  'use strict';
  const C=G.CONFIG;
  const enter=(m,mode,t=0)=>{m.mode=mode;m.t=t;};
  function damage(game,m,n){
    if(m.dead)return;
    if(m.mode==='stun')n=Math.round(n*1.5);
    m.hp-=n;m.hitFlash=.09;game.say(m.x,'−'+n,-85,'#ffdbba');
    if(m.hp>0)return;
    const s=game.state,b=m.kind==='boar';
    m.dead=true;m.respawn=20;
    s.bag.ore+=b?6+Math.floor(Math.random()*5):3+Math.floor(Math.random()*3);
    s.bag.embers+=b?3:2;
    if(Math.random()<C.MONSTERS[m.kind].fragment){s.fragments++;game.say(m.x,'碎片 +1',-114);}
    if(!b&&s.scouts<3){
      s.scouts++;
      game.ui.showBanner('斥候已除 · 今夜狼群 −'+s.scouts,'战利品已装入背篓');
    }
    game._spawnOreParticles(m.x,-34,10);return true;
  }
  function update(game,dt){
    const s=game.state,h=s.hero;
    for(const m of s.monsters){
      if(m.dead){
        if((m.respawn-=dt)<=0)Object.assign(m,G.Entities.createMonster(m.kind,m.home,s.night));
        continue;
      }
      const b=m.kind==='boar',cfg=C.MONSTERS[m.kind],dist=h.x-m.x,abs=Math.abs(dist);
      m.t-=dt;m.hitFlash-=dt;
      if(m.burnTimer>0){
        m.burnTimer-=dt;
        if((m.tick-=dt)<=0){m.tick=1;damage(game,m,8);if(m.dead)continue;}
      }
      if(!b&&m.hp<.3*m.maxHp&&m.mode!=='flee')enter(m,'flee',2);
      if(m.mode==='flee'){
        m.facing=-Math.sign(m.home-C.CAMP_X);m.x+=m.facing*172*dt;
        if(m.t<=0||Math.abs(m.x-m.home)>300){m.dead=true;m.respawn=20;}
        continue;
      }
      if(Math.abs(m.x-m.home)>300||h.faint)enter(m,'leash');
      switch(m.mode){
        case 'leash':
          m.facing=Math.sign(m.home-m.x);m.x+=m.facing*140*dt;
          if(Math.abs(m.x-m.home)<4){m.hp=m.maxHp;enter(m,'patrol');}
          break;
        case 'patrol':
          if(abs<=cfg.range){enter(m,'alert',.1);break;}
          if(Math.abs(m.x-m.home)>42)m.facing=Math.sign(m.home-m.x);
          m.x+=m.facing*cfg.patrol*dt;break;
        case 'alert':
          m.facing=Math.sign(dist)||m.facing;
          if(abs>cfg.range+12){enter(m,'leash');break;}
          if(!b&&abs>120)m.x+=m.facing*140*dt;
          else if(m.t<=0)enter(m,'windup',cfg.warn);
          break;
        case 'windup':
          if(b&&Math.random()<.45)game.dust(m.x);
          if(m.t<=0){enter(m,'attack',cfg.attack);m.hit=false;if(b)G.Audio.charge();}
          break;
        case 'attack':
          m.x+=m.facing*cfg.dash*dt;
          if(!m.hit&&abs<45){m.hit=true;game.hurt(cfg.dmg,m);}
          if(m.t<=0)enter(m,b?'stun':'recover',cfg.stun);
          break;
        default: if(m.t<=0)enter(m,'patrol');
      }
      m.x=Math.min(4095,Math.max(105,m.x));
    }
  }
  G.Monsters={update,damage};
  G.Wave=class {
    _damageWolf(wolf, dmg, isCrit, knockVx) {
      const s = this.state;
      const groundY = 0;
      wolf.hp -= dmg;
      wolf.hitFlash = 0.13;
      if (knockVx) {
        wolf.knockVx = wolf.kind === 'boss' ? knockVx * 0.28 : knockVx;
      }

      s.floatTexts.push(
        G.Entities.createFloatText(
          wolf.x + (Math.random() - 0.5) * 14,
          groundY - (wolf.kind === 'boss' ? 92 : 58),
          isCrit ? `暴击 -${dmg}` : `-${dmg}`,
          isCrit ? '#ffd85c' : '#ffecd2',
          isCrit ? 1.18 : 0.96
        )
      );

      if (wolf.hp <= 0 && !wolf.dead) {
        wolf.dead = true;
        s.wolvesKilled += 1;
        s.wood += wolf.rewardWood;
        s.ore += wolf.rewardOre;
        s.runEmbers += wolf.rewardEmbers;
        G.Storage.addEmbers(wolf.rewardEmbers);
        G.Audio.wolfHit();

        // Burst of dark fur & golden embers on defeat
        for (let i = 0; i < (wolf.kind === 'boss' ? 24 : 10); i++) {
          s.particles.push(
            G.Entities.createParticle({
              x: wolf.x,
              y: groundY - 26,
              vx: (Math.random() - 0.5) * 180,
              vy: -60 - Math.random() * 130,
              size: 5 + Math.random() * 4,
              color: i % 3 === 0 ? '#f49a3c' : '#3a4158',
              life: 0.45 + Math.random() * 0.25,
              gravity: 280,
              shape: 'square',
            })
          );
        }
        return true;
      }
      return false;
    }

    _updateNightWave(dt) {
      const s = this.state;
      const cfg = s.waveCfg;

      // Spawn boss halfway through boss wave
      if (cfg.boss && !s.bossSpawned && s.wolvesToSpawn <= Math.ceil(cfg.total * 0.65)) {
        s.bossSpawned = true;
        s.bossActive = true;
        const boss = G.Entities.createWolf('boss', 1, s.night, cfg);
        s.wolves.push(boss);
        this._triggerShake(7, 0.26);
        this.ui.showBanner('血月狼王登场！', '抵挡狼王冲锋，箭塔与重斧齐攻！', 'night');
      }

      if (s.wolvesToSpawn > 0) {
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const side = Math.random() < 0.52 ? 1 : -1;
          const kind = Math.random() < cfg.alphaChance ? 'alpha' : 'normal';
          s.wolves.push(G.Entities.createWolf(kind, side, s.night, cfg));
          s.wolvesToSpawn -= 1;
          s.spawnTimer = cfg.spawnInterval * (0.75 + Math.random() * 0.5);
        }
      }

      // Check night clear
      const aliveCount = s.wolves.filter((w) => !w.dead).length;
      if (s.wolvesToSpawn <= 0 && aliveCount === 0 && (!cfg.boss || s.bossSpawned)) {
        this._enterDawnPhase();
      }
    }

    _updateTower(dt) {
      const s = this.state;
      if (s.levels.tower <= 0) return;

      s.towerCd -= dt;
      if (s.towerCd > 0) return;

      const lv = s.levels.tower;
      const range = G.CONFIG.UPGRADES.tower.rangeByLevel[lv] || 320;
      const baseDmg = G.CONFIG.UPGRADES.tower.dmgByLevel[lv] || 20;
      const baseCd = G.CONFIG.UPGRADES.tower.cdByLevel[lv] || 1.4;
      const cd = baseCd / (1 + s.cards.flame_tower * 0.18);
      const burnDps = s.cards.flame_tower > 0 ? 10 + s.cards.flame_tower * 8 : 0;

      const candidates = s.wolves
        .filter((w) => !w.dead && Math.abs(w.x - G.CONFIG.TOWER_X) <= range)
        .sort((a, b) => Math.abs(a.x - G.CONFIG.CABIN_X) - Math.abs(b.x - G.CONFIG.CABIN_X));

      if (candidates.length === 0) return;

      const groundY = 0;
      const arrowCount = 1 + s.cards.arrow_rain;
      const originY = groundY - (106 + (lv - 1) * 8);

      for (let i = 0; i < arrowCount; i++) {
        const target = candidates[i % candidates.length];
        const leadX = target.x + target.facing * 24 + (i - (arrowCount - 1) / 2) * 14;
        s.arrows.push(G.Entities.createArrow(G.CONFIG.TOWER_X, originY, leadX, groundY - 26, baseDmg, burnDps));
      }

      G.Audio.arrowShoot();
      s.towerCd = cd;
    }

    _updateArrows(dt) {
      const s = this.state;
      const groundY = 0;

      for (const a of s.arrows) {
        if (!a.alive) continue;
        a.age += dt;
        a.vy += a.gravity * dt;
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        a.trail.push({ x: a.x, y: a.y });
        if (a.trail.length > 9) a.trail.shift();

        // Hit check against wolves
        for (const w of s.wolves) {
          if (w.dead) continue;
          const hitW = w.kind === 'boss' ? 46 : 30;
          const hitH = w.kind === 'boss' ? 76 : 48;
          if (Math.abs(a.x - w.x) <= hitW && a.y >= groundY - hitH && a.y <= groundY + 12) {
            a.alive = false;
            this._damageWolf(w, a.dmg, false, (a.vx >= 0 ? 1 : -1) * 55);
            if (a.burnDps > 0) {
              w.burnTimer = Math.max(w.burnTimer, 3.2);
              w.burnDps = Math.max(w.burnDps, a.burnDps);
            }
            for (let k = 0; k < 6; k++) {
              s.particles.push(
                G.Entities.createParticle({
                  x: a.x,
                  y: a.y,
                  vx: (Math.random() - 0.5) * 110,
                  vy: -30 - Math.random() * 80,
                  size: 4,
                  color: k % 2 === 0 ? '#ffdd74' : '#f06a24',
                  life: 0.3,
                  gravity: 160,
                  shape: 'spark',
                })
              );
            }
            break;
          }
        }

        if (a.y > groundY + 14 || a.age > 2.2) {
          a.alive = false;
        }
      }
      s.arrows = s.arrows.filter((a) => a.alive);
    }

    _updateWolves(dt) {
      const s = this.state;
      const cfg = G.CONFIG;
      const bonfireRadius = s.getBonfireRadius() * 0.72;
      const bonfireDps = (cfg.UPGRADES.bonfire.burnDpsByLevel[s.levels.bonfire - 1] || 6) + s.cards.bonfire_burn * 14;
      const groundY = 0;

      // Gentle bonfire heal at night
      const healRate = cfg.UPGRADES.bonfire.healByLevel[s.levels.bonfire - 1] || 1.2;
      s.cabinHp = Math.min(s.cabinMaxHp, s.cabinHp + healRate * 0.35 * dt);

      for (const w of s.wolves) {
        if (w.dead) continue;
        if (w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - dt);
        if (w.attackCd > 0) w.attackCd -= dt;

        // Bonfire burn zone
        if (Math.abs(w.x - cfg.BONFIRE_X) <= bonfireRadius) {
          w.burnTimer = Math.max(w.burnTimer, 0.45);
          w.burnDps = Math.max(w.burnDps, bonfireDps);
          if (s.cards.bonfire_burn > 0) {
            w.slowTimer = Math.max(w.slowTimer, 0.6);
          }
        }

        // Apply burn DOT
        if (w.burnTimer > 0) {
          w.burnTimer -= dt;
          w._burnTick = (w._burnTick || 0) + dt;
          if (w._burnTick >= 0.65) {
            w._burnTick = 0;
            this._damageWolf(w, Math.max(2, Math.round(w.burnDps * 0.65)), false, 0);
            if (w.dead) continue;
          }
        }

        if (w.slowTimer > 0) w.slowTimer -= dt;

        // Knockback velocity
        if (Math.abs(w.knockVx) > 6) {
          w.x += w.knockVx * dt;
          w.knockVx *= Math.pow(0.004, dt);
        } else {
          w.knockVx = 0;
          // Target cabin (x = CABIN_X + 35)
          const targetX = cfg.CABIN_X + 36;
          const distToCabin = targetX - w.x;
          w.facing = distToCabin >= 0 ? 1 : -1;

          let speedFactor = w.slowTimer > 0 ? 0.72 : 1;

          // Thorn barricade check
          if (s.cards.thorn_fence > 0) {
            const nearLeftFence = Math.abs(w.x - cfg.FENCE_LEFT_X) < 22;
            const nearRightFence = Math.abs(w.x - cfg.FENCE_RIGHT_X) < 22;
            if (nearLeftFence || nearRightFence) {
              speedFactor *= 0.42;
              w._thornTick = (w._thornTick || 0) + dt;
              if (w._thornTick >= 0.75) {
                w._thornTick = 0;
                const thornDmg = 10 + s.cards.thorn_fence * 10;
                this._damageWolf(w, thornDmg, false, -w.facing * 50);
                if (w.dead) continue;
              }
            }
          }

          // Boss lunge burst
          if (w.kind === 'boss') {
            w.leapTimer -= dt;
            if (w.leapTimer <= 0 && Math.abs(distToCabin) > 120) {
              w.leapTimer = 4.2;
              w.knockVx = w.facing * 260;
              this._triggerShake(4, 0.14);
            }
          }

          if (Math.abs(distToCabin) > 54) {
            w.x += w.facing * w.speed * speedFactor * dt;
          } else if (w.attackCd <= 0) {
            // Bite cabin!
            w.attackCd = w.kind === 'boss' ? 1.25 : 1.1;
            s.cabinHp = Math.max(0, s.cabinHp - w.dmg);
            s.cabinHitTimer = 0.22;
            G.Audio.cabinHit();
            this._triggerShake(w.kind === 'boss' ? 6 : 3.5, 0.16);
            s.floatTexts.push(
              G.Entities.createFloatText(cfg.CABIN_X + 20, groundY - 88, `木屋 -${w.dmg}`, '#ff785a', 1.05)
            );
            if (s.cabinHp <= 0) {
              this._triggerDefeat();
              return;
            }
          }
        }
      }

      s.wolves = s.wolves.filter((w) => !w.dead);
    }

  };
})(window.BonfireGame);