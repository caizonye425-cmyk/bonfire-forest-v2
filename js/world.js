(function(G){
  'use strict';
  const C=G.CONFIG,E=G.Entities;
  const zoneAt=x=>Object.keys(C.WORLD.ZONES).find(k=>Math.abs(x-C.CAMP_X)<=C.WORLD.ZONES[k])||'wall';
  const seedRandom=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function build(s){
    const rand=seedRandom(s.run*s.night),jitter=n=>Math.round((2*rand()-1)*n);
    s.duration=s.dayTimer=C.DAY_DURATION_BY_DAY[Math.min(s.night-1,6)];
    s.scouts=0;s.warned=false;s.resources=[];s.chests=[];s.monsters=[];s.landmarks=[];s.decals=[];
    s.hero.target=null;s.hero.anchor=null;s.hero.gather=null;
    const side=(rand()<.5?1:-1)*((s.run*s.night)%2?1:-1);
    const chest=s.night===1?1380:C.FAR_LAYOUT.chestSlots[Math.floor(rand()*3)]+jitter(20);
    s.chests.push(E.createChest(C.CAMP_X+side*chest));
    const bag=rand()<.25;
    for(const sign of [-1,1]){
      const at=d=>C.CAMP_X+sign*d;
      for(const [key,k,h] of [['sign_camp','sign',74],['fallen_log','log',42],['stele_mist','stele',111],['thorn_wall','wall',158]])
        s.landmarks.push({key,x:at(C.LANDMARKS[k]),h,sign});
      // Five points in 780px cannot all be active. Activate the middle birch after mining.
      const offset=jitter(25);
      const near=[...C.NEAR_LAYOUT.trees,...C.NEAR_LAYOUT.ores].sort((a,b)=>a-b).map(d=>d+offset+jitter(13));
      const far=[...C.FAR_LAYOUT.oaks,...C.FAR_LAYOUT.richOre].sort((a,b)=>a-b).map(d=>d+jitter(20));
      if(sign===side){
        if(chest<1550) {far[0]=Math.max(chest+110,far[0]);far[1]=Math.max(far[1],far[0]+110);}
        else if(chest<1800) {far[0]=1440+jitter(12);far[1]=chest-115;far[2]=chest+139;}
        else far[2]=Math.min(far[2],chest-110);
      }
      function point(d,i,rich){
        const ore=rich?i===1:i===1||i===4;
        const r=E.createResource(ore?'ore':'tree',at(d));
        r.rich=rich;r.key=ore?(rich?'ore_rich':'ore_vein'):(rich?'tree_oak_big':'tree_birch');
        r.h=ore?(rich?104:94):(rich?200:158);
        const img=G.Assets.images[r.key];
        r.w=img?.naturalHeight ? r.h*img.naturalWidth/img.naturalHeight : 96;
        r.standOffset=r.w/2+C.HERO.STAND_GAP;
        r.hidden=!rich&&i===2;r.index=i;r.sign=sign;
        s.resources.push(r);
      }
      near.forEach((d,i)=>point(d,i,false));far.forEach((d,i)=>point(d,i,true));
      if(bag&&sign!==side){
        s.resources.find(r=>r.x===at(near[0])).hidden=true;
        s.chests.push(E.createChest(at(near[0]),'bag'));
      }
      const home=sign===side?1640:1570;
      s.monsters.push(E.createMonster(sign===side?'boar':'scout',at(home+jitter(20)),s.night));
    }
    s.monsters.push(E.createMonster('scout',C.CAMP_X+side*1930,s.night));
    if(s.night>=3&&rand()<.4) s.monsters[2]=E.createMonster('scout',C.CAMP_X-side*1110,s.night);
    const keys=['pebbles_a','pebbles_b','leafpile_a','leafpile_b','tuft_a','tuft_b','tuft_c','mushroom'];
    for(let x=10;x<4200;x+=100+jitter(40)) s.decals.push(E.createDecal(x,16+jitter(11),'decal_'+keys[Math.floor(rand()*keys.length)]));
  }
  function reveal(s){
    for(const r of s.resources.filter(a=>a.hidden)){
      const active=s.resources.filter(a=>a.sign===r.sign&&!a.depleted&&!a.hidden&&!a.rich);
      if(s.chests.some(c=>!c.open&&Math.abs(c.x-r.x)<110)) continue;
      const xs=[...active.map(a=>a.x),r.x].sort((a,b)=>a-b);
      if(xs.every((x,i)=>i<2||x-xs[i-2]>390)) r.hidden=false;
    }
  }
  G.World={build,reveal,zoneAt};
})(window.BonfireGame);