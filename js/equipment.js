(function(G){
  'use strict';
  const defs=G.CONFIG.EQUIPMENT, grades=['普通','精良','传说'];
  const armor=[0,10,15,22];
  const value=(i,r)=>defs[i][2][r-1]||0;
  function describe(i,r){
    const n=value(i,r);
    return ['斧伤 +'+n+'% · 采集 +'+r+(r===3?' · 第四击必暴击':''),
      '生命 +'+n+' · 减伤 '+armor[r]+'%'+(r===3?' · 反伤 15':''),
      '移速 +'+n+'% · 营地额外 +30%',
      '点燃 '+n+'% · 篝火回血 +50%'][i];
  }
  function getStats(s){
    const [a,b,c,d]=s.gear;
    return {axe:1+value(0,a)/100,gather:a,max:100+value(1,b),resist:armor[b]/100,
      speed:1+value(2,c)/100+(c&&G.World.zoneAt(s.hero.x)==='camp'?.3:0),
      ignite:value(3,d)/100,heal:d?1.5:1};
  }
  function receive(game,item,accept=false){
    const s=game.state,{slot,rank}=item,old=s.gear[slot];
    if(old&&!accept){game.ui.compare(item);return;}
    s.gear[slot]=rank;
    s.hero.hp=Math.min(getStats(s).max,s.hero.hp+(slot===1?Math.max(0,value(1,rank)-value(1,old)):0));
    G.Storage.data.codex[slot]=Math.max(G.Storage.data.codex[slot]||0,rank);
    G.Storage.save();G.Audio.upgrade();
    game.say(s.hero.x,describe(slot,rank).split(' · ')[0],-109);
    game.ui.syncAll(s);
  }
  function roll(){
    const r=Math.random();
    return {slot:Math.floor(Math.random()*4),rank:r<.65?1:r<.94?2:3};
  }
  function open(game,c){
    const s=game.state;
    c.open=true;if(c.kind==='bag')G.World.reveal(s);s.hitstopTimer=.06;c.pop=.32;G.Audio.chest();
    game._spawnOreParticles(c.x,-45,18);
    const rand=Math.random(), gear=c.kind==='chest'&&(rand<.45||s.night>=2&&!s.gear.some(Boolean));
    const prize=gear?roll():c.kind==='bag'?{wood:10,ore:4,embers:1}:rand<.75?
      {fragments:2+Math.floor(Math.random()*2)}:{wood:25,ore:10,embers:3};
    const drop=G.Entities.createDrop('prize',c.x,-46,prize);
    drop.icon=gear?defs[prize.slot][1]:prize.fragments?'icon_fragment':'relic_bag';
    s.loots.push(drop);
  }
  function update(game,dt){
    const s=game.state,h=s.hero;
    for(const c of s.chests){
      if(c.open){c.pop=Math.max(0,(c.pop||0)-dt);continue;}
      c.progress=!h.faint&&!h.vx&&Math.abs(c.x-h.x)<=80?c.progress+dt:0;
      if(c.progress>=.8) open(game,c);
    }
    for(const d of s.loots){
      d.age+=dt;
      if(d.age<.46){d.x+=d.vx*dt;d.dy+=(d.vy+=650*dt)*dt;continue;}
      d.x+=(h.x-d.x)*Math.min(1,dt*14);d.dy+=(-42-d.dy)*dt*14;
      if(d.age<.76)continue;
      d.done=true;
      if(d.type==='prize'){
        const p=d.amount;
        if(p.rank)receive(game,p);
        else if(p.fragments){s.fragments+=p.fragments;game.say(h.x,'碎片 +'+p.fragments);}
        else{for(const k in p)s.bag[k]+=p[k];game.say(h.x,'补给已装入背篓');}
      }else s.bag[d.type]+=d.amount;
    }
    s.loots=s.loots.filter(d=>!d.done);
  }
  function exchange(game){
    const s=game.state;
    if(s.fragments<5||G.World.zoneAt(s.hero.x)!=='camp')return;
    s.fragments-=5;receive(game,roll());
  }
  G.Equipment={getStats,receive,roll,describe,grades,update,exchange};
})(window.BonfireGame);