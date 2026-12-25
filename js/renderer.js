(function(G){
  'use strict';
  const A=G.Assets,C=G.CONFIG,TAU=Math.PI*2;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  class Renderer{
    constructor(canvas){
      this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
      this.mask=document.createElement('canvas');
      this.frame={sprites:0,shadows:0};this.resize();
    }
    resize(){
      const box=this.canvas.parentNode.getBoundingClientRect();
      this.dpr=window.devicePixelRatio||1;
      this.width=box.width;this.height=box.height;
      for(const k of ['width','height']){
        this.canvas[k]=Math.round(this[k]*this.dpr);
        this.mask[k]=Math.round(this[k]);
      }
      this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
    }
    getGroundY(){return Math.round(this.height*C.GROUND_RATIO);}
    glow(x,y,r,color,c=this.ctx){
      const gradient=c.createRadialGradient(x,y,0,x,y,r);
      gradient.addColorStop(0,color);gradient.addColorStop(1,'transparent');
      c.fillStyle=gradient;c.fillRect(x-r,y-r,r*2,r*2);
    }
    tag(x,y,text,color='#ffedba'){
      const c=this.ctx;
      c.save();c.font='bold 14px "Microsoft YaHei",sans-serif';c.textAlign='center';
      const w=c.measureText(text).width+16;
      c.fillStyle='rgba(29,23,29,.82)';c.beginPath();c.roundRect(x-w/2,y-17,w,24,7);c.fill();
      c.fillStyle=color;c.fillText(text,x,y);c.restore();
    }
    tile(key,cam,w,y,h,top=0,end=1){
      const c=this.ctx,img=A.get(key);
      if(!img)return;
      const first=Math.floor((cam-10)/w);
      for(let i=first;i*w-cam<this.width+10;i++){
        const flip=!A.native(key)||key.startsWith("bg_") ? i%2!==0 : false;
        c.save();c.translate(Math.round(i*w-cam)+(flip?w:0),y);c.scale(flip?-1:1,1);
        c.drawImage(img,0,top*img.naturalHeight,img.naturalWidth,(end-top)*img.naturalHeight,0,0,w,h);c.restore();
      }
    }
    landscape(s){
      const c=this.ctx,X=s.cameraX,Y=this.getGroundY(),H=this.height,W=this.width;
      const t=s.nightFactor>.48?'night':'day',bg='bg_'+t;
      const layer=(k,f,w,y,h,a,b)=>{
        const key=k+'_'+t;
        this.tile(key,X*f,w,y,h,...(A.native(key)?[]:[a,b]));
      };
      const top=Y-56,road=Y+35;
      layer('bg_sky',.05,530,-8,top+10,0,.54);
      // Preserve sky gradient, then reveal the old forest progressively if layers are absent.
      if(!A.native('bg_far_trees_'+t)){
        layer('bg_far_trees',.15,460,-8,top+12,0,.555);
        if(!this.sky||this.skyKey!==t){
          this.sky=document.createElement('canvas');this.skyKey=t;
          this.sky.width=720;this.sky.height=260;
          const b=this.sky.getContext('2d'),img=A.get(bg);
          if(img)b.drawImage(img,0,0);
          const g=b.createLinearGradient(0,120,0,260);
          g.addColorStop(0,'white');g.addColorStop(1,'transparent');
          b.globalCompositeOperation='destination-in';b.fillStyle=g;b.fillRect(0,0,720,260);
        }
        const dx=(X-1905)*.05;
        c.drawImage(this.sky,-130-dx,-8,W+260,(top+12)*260/710);
      }else layer('bg_far_trees',.15,720,top*.25,top*.75+3);
      if(A.native('bg_mid_trees_'+t))layer('bg_mid_trees',.4,650,top*.18,top*.82+4);
      else{
        c.save();c.globalAlpha=.78;
        const birch=A.get('tree_birch');
        for(let i=0;i<7&&birch;i++){
          const u=i*388-X*.4;
          if(u>-100&&u<W+100)c.drawImage(birch,u-55,top-187,110,191);
        }
        c.restore();
      }
      if(A.native('ground_tile_'+t)) this.tile(bg,X,450,top,road-top+2,.585,.795);
      layer('ground_tile',1,450,top,road-top+2,.585,.795);
      if(A.native('cliff_tile'))this.tile('cliff_tile',X,450,road,H-road+10);
      else this.tile(bg,X,450,road,H-road+10,.795,1);
      this.layers={sky:-X*.05,far:-X*.15,mid:-X*.4,ground:-X,foreground:-X*1.25};
      for(const d of s.decals){
        const x=Math.round(d.x-X);if(x< -50||x>W+50)continue;
        const im=A.get(d.key);if(!im)continue;
        if(A.native(d.key))c.drawImage(im,x,Y+d.dy-23,34,25);
        else{
          const grass=A.get('ground_tile_'+t);
          if(grass&&A.native('ground_tile_'+t)){
            c.save();c.beginPath();c.ellipse(x,Y+d.dy-4,14,5,0,0,TAU);c.clip();
            c.drawImage(grass,d.x%750,0,74,31,x-14,Y+d.dy-10,28,13);c.restore();
          }else c.drawImage(im,47,938,51,29,x,Y+d.dy-10,25,14);
        }
      }
      const fog=clamp((Math.abs(s.hero.x-2100)-1170)/250,0,1);
      if(fog){
        c.save();c.globalAlpha=fog;
        if(A.native('fog_strip'))this.tile('fog_strip',X,600,0,Y);
        const g=c.createLinearGradient(0,0,0,Y);
        g.addColorStop(0,'#282c64c7');g.addColorStop(.8,'#61639788');g.addColorStop(1,'#433f7838');
        c.fillStyle=g;c.fillRect(0,0,W,Y);c.restore();
      }
    }
    drawActor(key,backups,x,y,h,flip=false,opts={}){
      const c=this.ctx;
      let img=A.get(key);
      if(!img&&!A.failed.has(key))img=backups.map(k=>A.get(k)).find(A.isDrawable);
      if(!A.isDrawable(img))return false;
      const w=img.naturalWidth*h/img.naturalHeight;
      c.save();c.translate(x,y);
      c.beginPath();c.ellipse(0,0,.42*w,Math.min(8,.085*h),0,0,TAU);
      c.fillStyle='rgba(40,21,22,.32)';c.fill();this.frame.shadows++;
      if(opts.ring){
        c.beginPath();c.ellipse(0,0,36,9,0,0,TAU);
        c.strokeStyle='#ffdf72dc';c.lineWidth=2.6;c.stroke();
        c.fillStyle='#ffab2854';c.fill();
      }
      c.scale((flip?-1:1)*(opts.squeeze||1),1);c.rotate(opts.rot||0);
      if(opts.warm){c.shadowColor='#ffae43';c.shadowBlur=12;}
      if(opts.filter)c.filter=opts.filter;
      c.drawImage(img,-w/2,-h+(opts.bob||0),w,h);
      this.frame.sprites++;this.frame.keys.push(key);
      c.restore();return true;
    }
    entities(s){
      const c=this.ctx,items=[],labels=[],t=s.elapsed,h=s.hero;
      const visible=x=>x>s.cameraX-150&&x<s.cameraX+this.width+150;
      const actor=(key,x,y,height,flip,opts)=>{if(visible(x))items.push({key,x,y,height,flip,opts});};
      actor('cabin_lv'+s.levels.cabin,C.CABIN_X,-22,125+12*s.levels.cabin,false,{filter:s.cabinHitTimer?'brightness(1.6)':''});
      if(s.levels.tower)actor('tower',C.TOWER_X,-35,128+9*s.levels.tower);
      if(s.cards.thorn_fence)for(const x of [1925,2275])actor('fence',x,-8,55);
      actor('bonfire',C.BONFIRE_X,-7,70+Math.sin(t*8)*1.8);
      for(const l of s.landmarks){
        if(!visible(l.x))continue;
        actor(l.key,l.x,-28,l.h,l.sign<0);
        if(l.key==='stele_mist'&&Math.abs(l.x-s.cameraX-this.width/2)<this.width/2-55)labels.push([l.x,-155,'迷雾林地 · 夜前回营']);
        if(l.key==='sign_camp'&&Math.abs(l.x-s.cameraX-this.width/2)<this.width/2-52)labels.push([l.x,-119,l.sign>0?'白桦近林 →':'← 白桦近林']);
      }
      for(const r of s.resources){
        if(r.hidden||!visible(r.x))continue;
        if(r.depleted){
          const ore=r.type==='ore';
          actor(ore?'ore_rubble':'stump',r.x,-4,36,false,{filter:ore&&!A.native('ore_rubble')?'grayscale(1)':''});
          labels.push([r.x,-99,s.phase==='day'?'晨间再生 · '+Math.ceil(s.dayTimer)+'s 后入夜':'晨间再生 · 余 '+(s.wolvesToSpawn+s.wolves.length)+' 狼']);
        }else{
          if(r.rich&&r.type==='ore')this.glow(r.x,-58,89,'#ff9e2ee6');
          actor(r.key,r.x,-5,r.h);
          if(r.hp<r.maxHp)labels.push([r.x,-r.h-14,(r.type==='tree'?'木 ':'矿 ')+r.hp+'/'+r.maxHp]);
        }
      }
      for(const ch of s.chests){
        if(ch.kind==='bag'&&ch.open)continue;
        const key=ch.kind==='bag'?'relic_bag':ch.open?'chest_old_open':'chest_old_closed';
        actor(key,ch.x,-6,(ch.kind==='bag'?44:62)+(ch.pop||0)*34);
        if(!ch.open||ch.pop){
          this.glow(ch.x,-46,72,'#ffdc58bf');
          labels.push([ch.x,-95,ch.kind==='bag'?'遗物包':ch.open?'已开启':'老旧宝箱']);
          if(ch.progress&&!ch.open){
            c.strokeStyle='#fff39a';c.lineWidth=4;c.beginPath();c.arc(ch.x,-130,13,-Math.PI/2,TAU*ch.progress/.8-Math.PI/2);c.stroke();
          }
        }
      }
      for(const b of s.baskets){actor('lost_basket',b.x,-1,51);labels.push([b.x,-69,'遗落背篓']);}
      for(const m of [...s.monsters,...s.wolves]){
        if(m.dead||!visible(m.x))continue;
        let key='wolf_'+m.kind,ht=m.kind==='boss'?96:m.kind==='alpha'?66:53;
        const warn=m.mode==='windup'||m.mode==='alert',boar=m.kind==='boar';
        if(m.dayMob){
          key=m.kind+'_walk_'+(Math.floor(t*8)%4);ht=boar?73:57;
          if(m.mode==='windup')key=m.kind+'_windup';
          if(m.mode==='attack') key=boar?'boar_charge_'+(Math.floor(t*12)%2):'scout_lunge';
          if(m.mode==='flee')key='scout_flee';
          if(m.mode==='stun')key='boar_stun';
          if(warn){
            c.save();c.beginPath();c.ellipse(m.x,0,C.MONSTERS[m.kind].range,20,0,0,TAU);
            c.fillStyle='#f4272152';c.fill();c.strokeStyle='#ff3b27';c.lineWidth=3;c.setLineDash([9,6]);c.stroke();c.restore();
            this.glow(m.x,-40,68,'#ff2200c7');
          }
        }
        const name=boar?'荆棘野猪':m.dayMob?'斥候':'狼';
        const status=warn?'! ':m.mode==='stun'?'眩晕 ':m.mode==='flee'?'逃跑 ':'';
        if(m.dayMob||m.hp<m.maxHp)labels.push([m.x,-ht-22,status+name+' '+m.hp,warn?'#ff8464':'#ffe9c5']);
        actor(key,m.x,-1,ht,m.facing>0,{bob:Math.sin(t*15)*2,filter:m.hitFlash>0?'brightness(1.9)':warn?'sepia(1) saturate(4) hue-rotate(-35deg)':''});
      }
      const act=h.faint?'faint':h.iframe>.3?'hurt':h.attackAnim?'attack':h.vx?'run':'idle';
      const idx=act==='run'?Math.floor(h.stride*12)%6:act==='attack'?Math.floor((.22-h.attackAnim)*18):Math.floor(t*4)%4;
      const key='hero_'+act+(['hurt','faint'].includes(act)?'':'_'+idx);
      h.state=act;
      if(![...A.failed].some(k=>k.startsWith('hero_'))){
        actor(key,h.x,1,h.faint?48:C.HERO.DRAW_H,h.facing<0,{warm:s.nightFactor>.2,ring:!h.faint,
          rot:h.faint&&!A.native(key)?1.25:h.vx?.07:act==='attack'?.12:0,
          squeeze:h.turn?.85:1,bob:h.vx?-Math.abs(Math.sin(h.stride*12))*4:0,
          filter:h.iframe>.3?'brightness(1.6) sepia(1) saturate(4) hue-rotate(-35deg)':''});
      }
      items.sort((a,b)=>a.y-b.y);
      for(const a of items)this.drawActor(a.key,[],a.x,a.y,a.height,a.flip,a.opts);
      this.labels=labels;
    }
    night(s){
      const f=s.nightFactor;if(f<.01)return;
      const c=this.ctx,b=this.mask.getContext('2d'),y=this.getGroundY(),x=s.cameraX;
      const lamps=[[C.BONFIRE_X-x,y-40,138],[C.CABIN_X-x,y-81,95],[s.hero.x-x,y-42,70]];
      b.clearRect(0,0,this.width,this.height);
      b.fillStyle='#2a3358';b.fillRect(0,0,this.width,this.height);
      b.globalCompositeOperation='destination-out';
      for(const [u,v,r] of lamps)this.glow(u,v,r,'white',b);
      b.globalCompositeOperation='source-over';
      c.save();c.globalAlpha=.55*f;c.globalCompositeOperation='multiply';c.drawImage(this.mask,0,0);
      c.globalCompositeOperation='lighter';
      for(const [u,v,r] of lamps)this.glow(u,v,r,'#ff8a344d');
      c.restore();
    }
    overlay(s){
      const c=this.ctx,W=this.width,H=this.height,h=s.hero,p=this.input.pad;
      if(s.phase==='day'||s.phase==='night'){
        const d=h.x-C.CAMP_X,left=d>0;
        if(Math.abs(d)>600||(s.warned&&Math.abs(d)>190))
          this.tag(left?58:W-58,30,(left?'← ':'')+'营地 '+Math.round(Math.abs(d)/10)+'m'+(left?'':' →'));
        const ch=s.chests[0];
        if(!ch.open&&Math.abs(ch.x-h.x)<700&&Math.abs(ch.x-h.x)>135&&s.phase==='day'){
          const right=ch.x>h.x,x=right?W-45:45;
          this.glow(x,26,36+5*Math.sin(s.elapsed*8),'#ffbe20');
          this.tag(x,30,right?'宝箱 →':'← 宝箱');
        }
        if(h.target!=null)this.tag(h.target-s.cameraX,this.getGroundY()+26,'◆');
        if(p&&!G.Storage.data.tap){
          c.save();c.lineWidth=2;c.strokeStyle='#ffe4a8aa';
          for(const r of [48,22]){
            c.beginPath();c.arc(p.x+(r===48?0:clamp(p.dx,-48,48)),p.y,r,0,TAU);
            c.fillStyle=r===48?'#2a181838':'#ffc05499';c.fill();c.stroke();
          }
          c.restore();
        }
      }
      const v=c.createRadialGradient(W/2,H/2,H*.21,W/2,H/2,Math.hypot(W,H)/2);
      v.addColorStop(0,'transparent');v.addColorStop(1,h.iframe>.27?'#ff140179':'#1b10214a');
      c.fillStyle=v;c.fillRect(0,0,W,H);
      if(h.faint){c.fillStyle='rgba(0,0,0,'+(1-h.faint/.6)+')';c.fillRect(0,0,W,H);}
    }
    render(s,dt){
      const c=this.ctx,Y=this.getGroundY(),X=s.cameraX;
      this.frame={shadows:0,sprites:0,keys:[]};A.verify();
      c.save();c.translate(G.Camera.shake(s),G.Camera.shake(s));
      c.fillStyle='#383245';c.fillRect(-8,-8,this.width+16,this.height+16);
      this.landscape(s);
      c.save();c.translate(-X,Y);
      this.glow(C.BONFIRE_X,-28,s.getBonfireRadius(),'#ffb63080');
      this.entities(s);
      for(const d of s.loots){
        const img=A.get(d.icon||(d.type==='wood'?'stump':'ore_vein')),r=d.icon?21:8;
        if(img)c.drawImage(img,d.x-r,d.dy-r,r*2,r*2);
      }
      this._drawArrows(c,s);this._drawMeteors(c,s);this._drawParticles(c,s);c.restore();
      this.night(s);
      const rects=[];
      const tag=(x,y,msg,color)=>{
        c.font='bold 14px "Microsoft YaHei",sans-serif';
        const half=c.measureText(msg).width/2+9;
        if(x<0||x>this.width)return;
        x=clamp(x,half+2,this.width-half-2);
        while(rects.some(r=>Math.abs(x-r.x)<half+r.half&&Math.abs(y-r.y)<26))y-=27;
        rects.push({x,y,half});this.tag(x,y,msg,color);
      };
      for(const [x,y,msg,color] of this.labels)tag(x-X,Y+y,msg,color);
      for(const f of s.floatTexts){
        c.save();c.globalAlpha=clamp(f.life*4,0,1);
        tag(f.x-X,Y+f.dy,f.text,f.color);c.restore();
      }
      c.save();c.globalAlpha=.66;
      if(A.native('fg_grass_tile'))this.tile('fg_grass_tile',1.25*X,495,this.height-53,55);
      else if(A.native('ground_tile_day'))this.tile('ground_tile_'+(s.nightFactor>.48?'night':'day'),1.25*X,520,this.height-25,34,0,.16);
      else this.tile('bg_day',1.25*X,360,this.height-22,35,.757,.81);
      c.restore();c.restore();
      this.overlay(s);
      G.Debug.track(this,s,dt);
    }
    _drawArrows(ctx, state) {
      for (const a of state.arrows) {
        if (!a.alive) continue;

        // Fiery ribbon trail
        if (a.trail.length > 1) {
          ctx.save();
          for (let i = 1; i < a.trail.length; i++) {
            const p0 = a.trail[i - 1];
            const p1 = a.trail[i];
            const frac = i / a.trail.length;
            ctx.strokeStyle = `rgba(255, ${Math.round(115 + frac * 115)}, 36, ${frac * 0.85})`;
            ctx.lineWidth = 2 + frac * 4.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Crisp flaming pixel arrow
        const angle = Math.atan2(a.vy, a.vx);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(angle);
        // Shaft
        ctx.fillStyle = '#6c4223';
        ctx.fillRect(-13, -1.8, 22, 3.6);
        // Fletching
        ctx.fillStyle = '#e05a2b';
        ctx.fillRect(-15, -4, 5, 2.5);
        ctx.fillRect(-15, 1.5, 5, 2.5);
        // Blazing arrowhead
        ctx.fillStyle = '#ff982b';
        ctx.beginPath();
        ctx.arc(10, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b8';
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(7, -3.5);
        ctx.lineTo(7, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    _drawMeteors(ctx, state) {
      for (const m of state.meteors) {
        ctx.save();
        const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 0.16, m.y - m.vy * 0.16);
        grad.addColorStop(0, 'rgba(255, 232, 140, 0.95)');
        grad.addColorStop(0.4, 'rgba(244, 114, 34, 0.78)');
        grad.addColorStop(1, 'rgba(220, 56, 20, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 0.16, m.y - m.vy * 0.16);
        ctx.stroke();

        ctx.fillStyle = '#fff5c8';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawParticles(ctx, state) {
      for (const p of state.particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = a * p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.shape === 'smoke') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (1.8 - a * 0.8), 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3 * a;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (2.2 - a), 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.shape === 'spark') {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size, -1.6, p.size * 2, 3.2);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * (p.shape === 'leaf' ? 0.65 : 1));
        }
        ctx.restore();
      }
    }


  }
  G.Renderer=Renderer;
})(window.BonfireGame);