(function () {
  'use strict';
  const G = (window.BonfireGame = window.BonfireGame || {});

  let nextEntityId = 1;

  G.Entities = {
    createChest(x,kind='chest') { return {x,kind,progress:0,open:false}; },
    createMonster(kind,x,day) {
      const hp=Math.round(G.CONFIG.MONSTERS[kind].hp * (1+.3*Math.min(3, Math.floor((day-1)/2))));
      return {kind,x,home:x,hp,maxHp:hp,facing:-Math.sign(x-G.CONFIG.CAMP_X),mode:'patrol',
        t:0,dead:false,burnTimer:0,hitFlash:0,day,dayMob:true};
    },
    createDecal(x,dy,key) { return {x,dy,key}; },
    createDrop(type,x,dy,amount) {return {type,x,dy,amount,age:0,vx:(Math.random()-.5)*140,vy:-165};},
    createResource(type, x) {
      const isTree = type === 'tree';
      return {
        id: nextEntityId++,
        type, // 'tree' | 'ore'
        x,
        hp: isTree ? 4 : 5,
        maxHp: isTree ? 4 : 5,
        yieldPerHit: isTree ? 3 : 2,
        yieldFinal: isTree ? 8 : 5,
        shakeTimer: 0,
        depleted: false,
        scale: isTree ? 0.92 + Math.random() * 0.18 : 0.94 + Math.random() * 0.14,
      };
    },

    createWolf(kind, side, night, waveCfg) {
      const x = G.CONFIG.CAMP_X + side * 1300;
      const isBoss = kind === 'boss';
      const isAlpha = kind === 'alpha';
      const baseHp = isBoss ? 340 : isAlpha ? 76 : 44;
      const baseSpeed = isBoss ? 68 : isAlpha ? 124 : 84;
      const baseDmg = isBoss ? 22 : isAlpha ? 11 : 7;

      return {
        id: nextEntityId++,
        kind, // 'normal' | 'alpha' | 'boss'
        x,
        vx: 0,
        facing: side < 0 ? 1 : -1, // 1 = moving right, -1 = moving left
        hp: Math.round(baseHp * waveCfg.hpMult),
        maxHp: Math.round(baseHp * waveCfg.hpMult),
        speed: baseSpeed * waveCfg.speedMult * (0.94 + Math.random() * 0.12),
        dmg: Math.round(baseDmg * waveCfg.dmgMult),
        attackCd: 0,
        burnTimer: 0,
        burnDps: 0,
        slowTimer: 0,
        hitFlash: 0,
        knockVx: 0,
        bobPhase: Math.random() * Math.PI * 2,
        leapTimer: isBoss ? 3.5 : 0,
        dead: false,
        rewardWood: isBoss ? 24 : isAlpha ? 4 : 2,
        rewardOre: isBoss ? 14 : isAlpha ? 2 : 0,
        rewardEmbers: isBoss ? 28 : isAlpha ? 3 : 1,
      };
    },

    createArrow(x, y, targetX, targetY, dmg, burnDps) {
      const dx = targetX - x;
      const dist = Math.max(40, Math.abs(dx));
      const flightTime = Math.min(0.75, Math.max(0.28, dist / 520));
      const gravity = 460;
      const vx = dx / flightTime;
      const vy = (targetY - y - 0.5 * gravity * flightTime * flightTime) / flightTime;
      return {
        id: nextEntityId++,
        x,
        y,
        vx,
        vy,
        gravity,
        dmg,
        burnDps,
        trail: [],
        alive: true,
        age: 0,
      };
    },

    createParticle(opts) {
      return {
        x: opts.x,
        y: opts.y,
        vx: opts.vx || 0,
        vy: opts.vy || 0,
        size: opts.size || 4,
        color: opts.color || '#f4a83b',
        alpha: 1,
        life: opts.life || 0.5,
        maxLife: opts.life || 0.5,
        gravity: opts.gravity !== undefined ? opts.gravity : 240,
        shape: opts.shape || 'square', // 'square' | 'leaf' | 'spark' | 'smoke' | 'ring'
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
      };
    },

    createFloatText(x, dy, text, color, scale) {
      return {
        x,
        dy,
        vy: -42,
        text,
        color: color || '#fff4d6',
        scale: scale || 1,
        life: 0.92,
        maxLife: 0.92,
      };
    },
  };
  G.Effects=class {
    _updateMeteors(dt) {
      const s = this.state;
      for (const m of s.meteors) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y >= m.targetY) {
          m.done = true;
          for (let i = 0; i < 10; i++) {
            s.particles.push(
              G.Entities.createParticle({
                x: m.x,
                y: m.targetY,
                vx: (Math.random() - 0.5) * 190,
                vy: -60 - Math.random() * 140,
                size: 6,
                color: i % 2 === 0 ? '#ffe48a' : '#ef6324',
                life: 0.42,
                gravity: 240,
                shape: 'spark',
              })
            );
          }
        }
      }
      s.meteors = s.meteors.filter((m) => !m.done);
    }

    _updateCampParticles(dt) {
      const s = this.state;
      const groundY = 0;

      // Chimney smoke curling up from cabin
      s.chimneyTimer -= dt;
      if (s.chimneyTimer <= 0) {
        s.chimneyTimer = 0.42;
        const chimneyOffsetY = s.levels.cabin === 1 ? 92 : s.levels.cabin === 2 ? 112 : 136;
        s.particles.push(
          G.Entities.createParticle({
            x: G.CONFIG.CABIN_X - 30 + (Math.random() - 0.5) * 6,
            y: groundY - chimneyOffsetY,
            vx: 10 + Math.random() * 10,
            vy: -24 - Math.random() * 12,
            size: 5 + Math.random() * 4,
            color: 'rgba(225, 224, 232, 0.55)',
            life: 1.5,
            gravity: -6,
            shape: 'smoke',
          })
        );
      }

      // Rising campfire embers
      s.emberSparkTimer -= dt;
      if (s.emberSparkTimer <= 0) {
        s.emberSparkTimer = 0.16;
        s.particles.push(
          G.Entities.createParticle({
            x: G.CONFIG.BONFIRE_X + (Math.random() - 0.5) * 20,
            y: groundY - 22,
            vx: (Math.random() - 0.5) * 22,
            vy: -38 - Math.random() * 34,
            size: 3 + Math.random() * 2,
            color: Math.random() < 0.5 ? '#ffd466' : '#f47a2a',
            life: 0.75 + Math.random() * 0.4,
            gravity: -15,
            shape: 'square',
          })
        );
      }
    }

    _spawnWoodParticles(x, y, count) {
      const s = this.state;
      const colors = ['#f0a83c', '#d8732e', '#c99358', '#f6cf6b'];
      for (let i = 0; i < count; i++) {
        s.particles.push(
          G.Entities.createParticle({
            x: x + (Math.random() - 0.5) * 24,
            y: y + (Math.random() - 0.5) * 24,
            vx: (Math.random() - 0.5) * 140,
            vy: -55 - Math.random() * 110,
            size: 5 + Math.random() * 4,
            color: colors[i % colors.length],
            life: 0.55 + Math.random() * 0.3,
            gravity: 220,
            shape: i % 2 === 0 ? 'leaf' : 'square',
          })
        );
      }
    }

    _spawnOreParticles(x, y, count) {
      const s = this.state;
      const colors = ['#ffe178', '#f5a531', '#ffba42', '#7a6c64'];
      for (let i = 0; i < count; i++) {
        s.particles.push(
          G.Entities.createParticle({
            x: x + (Math.random() - 0.5) * 20,
            y: y + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 150,
            vy: -70 - Math.random() * 120,
            size: 4 + Math.random() * 3.5,
            color: colors[i % colors.length],
            life: 0.45 + Math.random() * 0.25,
            gravity: 280,
            shape: 'spark',
          })
        );
      }
    }

    _updateParticlesAndText(dt) {
      const s = this.state;
      for (const p of s.particles) {
        p.life -= dt;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      }
      s.particles = s.particles.filter((p) => p.life > 0);

      for (const ft of s.floatTexts) {
        ft.life -= dt;
        ft.dy += ft.vy * dt;
        ft.vy *= Math.pow(0.18, dt);
      }
      s.floatTexts = s.floatTexts.filter((ft) => ft.life > 0);
    }
  };
})();
