(function(G){
  'use strict';
  // Local file URLs have no directory API. check_assets.py --sync records the installed keys.
  const installed = ["bg_day", "bg_night", "boar_charge_0", "boar_stun", "boar_walk_0", "boar_walk_1", "boar_windup", "bonfire", "cabin_lv1", "cabin_lv2", "cabin_lv3", "card_arrow_rain", "card_bonfire_burn", "card_double_chop", "card_flame_tower", "card_ore_crit", "card_thorn_fence", "card_warm_soup", "card_whirl_axe", "chest_old_closed", "chest_old_open", "cliff_tile", "fallen_log", "fence", "ground_tile_day", "ground_tile_night", "hero_attack", "hero_faint", "hero_hurt", "hero_idle", "hero_run", "hero_run_0", "hero_run_1", "hero_run_2", "hero_run_3", "icon_armor_wolfhide", "icon_axe_tempered", "icon_boots_redwind", "icon_charm_flint", "icon_fragment", "lost_basket", "ore_rich", "ore_rubble", "ore_vein", "relic_bag", "scout_flee", "scout_lunge", "scout_walk_0", "scout_walk_1", "scout_windup", "sign_camp", "stele_mist", "stump", "thorn_wall", "tower", "tree_birch", "tree_oak_big", "wolf_alpha", "wolf_boss", "wolf_normal"]; // inventory
  const fallback = {
    hero_hurt:'hero_idle',hero_faint:'hero_hurt', ore_rich:'ore_vein',ore_rubble:'stump',
    boar_walk_0:'wolf_alpha',boar_windup:'boar_walk_0',boar_stun:'boar_walk_0',
    scout_walk_0:'wolf_normal',scout_windup:'scout_walk_0',scout_lunge:'scout_walk_0',scout_flee:'scout_walk_0',
    chest_old_closed:'card_warm_soup',chest_old_open:'card_bonfire_burn',relic_bag:'card_warm_soup',
    lost_basket:'card_warm_soup',icon_axe_tempered:'card_whirl_axe',icon_armor_wolfhide:'card_thorn_fence',
    icon_boots_redwind:'card_double_chop',icon_charm_flint:'card_bonfire_burn',icon_fragment:'card_ore_crit',
    sign_camp:'fence',stele_mist:'fence',fallen_log:'stump',thorn_wall:'fence',tree_oak_big:'tree_birch',
    cliff_tile:'bg_day',fg_grass_tile:'bg_day',fog_strip:'bg_night'
  };
  function frames(base,n,backup){
    return Array.from({length:n},(_,i)=>{
      const key=base+'_'+i;
      fallback[key] ||= i ? base+'_0' : backup;
      return key;
    });
  }
  for(const t of ['idle','attack','run']) frames('hero_'+t,t==='run'?6:4,'hero_'+t);
  fallback.hero_run_4='hero_run_2'; fallback.hero_run_5='hero_run_1';
  for(const t of ['boar','scout']) frames(t+'_walk',4,'wolf_normal');
  frames('boar_charge',2,'boar_walk_0');
  for(const t of ['day','night']) for(const k of ['bg_sky','bg_far_trees','bg_mid_trees','ground_tile'])
    fallback[k+'_'+t]='bg_'+t;
  for(const k of ['pebbles_a','pebbles_b','leafpile_a','leafpile_b','tuft_a','tuft_b','tuft_c','mushroom'])
    fallback['decal_'+k]='bg_day';
  fallback.hero_run='hero_idle';
  fallback.hero_attack='hero_idle';
  const ready=i=>!!i && i.complete && i.naturalWidth>0;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const A=G.Assets={
    images:{}, manifest:{}, failed:new Set(), loaded:false, frames, isDrawable:ready,
    native:k=>installed.includes(k)&&!A.aliases.includes(k),
    aliases:Object.keys(fallback).filter(k=>!installed.includes(k)),
    async load(k){
      for(const delay of [0,250,600,1200]){
        if(delay) await wait(delay);
        const img=new Image();
        await new Promise(done=>{img.onload=img.onerror=done;img.src='assets/'+k+'.png';});
        if(ready(img)){this.images[k]=img;this.failed.delete(k);return;}
      }
      if(fallback[k]&&!this.loaded){
        if(!this.aliases.includes(k))this.aliases.push(k);
      }else this.fail(k);
    },
    async loadAll(){
      await Promise.all(installed.map(k=>this.load(k)));
      this.link();this.loaded=true;
    },
    link(){
      for(const k of Object.keys(fallback)){
        if(this.native(k)) continue;
        let name=fallback[k];
        while(!this.native(name)&&fallback[name])name=fallback[name];
        this.images[k]=this.images[name];
      }
      for(const k of new Set([...installed,...Object.keys(fallback)])){
        this.manifest[k]=this.images[k]?.getAttribute('src');
        if(!ready(this.images[k])) this.fail(k);
      }
    },
    get(k){const img=this.images[k];if(ready(img)) return img;this.fail(k);return null;},
    fail(k){
      if(this.failed.has(k)) return;
      this.failed.add(k);
      const b=document.getElementById('asset-error');
      b.textContent='素材加载失败 · '+[...this.failed].slice(0,3).join('.png / ')+'.png · 点我重试';
      b.hidden=false;
      b.onclick=async()=>{
        b.disabled=true;
        const bad=[...this.failed];this.failed.clear();
        await Promise.all(bad.filter(this.native).map(key=>this.load(key)));
        this.link();G.instance.ui.signature=null;G.instance.ui.syncAll(G.instance.state);b.disabled=false;b.hidden=!this.failed.size;
      };
    },
    verify(){
      for(const k in this.manifest) if(!ready(this.images[k])) this.fail(k);
      return !this.failed.size;
    }
  };
})(window.BonfireGame);