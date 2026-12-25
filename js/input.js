(function(G){
  'use strict';
  G.Input=class {
    constructor(game){
      this.game=game;this.reset();
      const el=game.canvas;
      el.addEventListener('pointerdown',e=>{
        if(this.pad||!['day','night'].includes(game.state.phase)||game.state.paused) return;
        const r=el.getBoundingClientRect(), x=e.clientX-r.left,y=e.clientY-r.top;
        if(y<.4*r.height&&!G.Storage.data.tap) return;
        G.Audio.init();
        el.setPointerCapture(e.pointerId);
        this.pad={id:e.pointerId,x,y,dx:0,time:0,moved:false,left:r.left};
      });
      el.addEventListener('pointermove',e=>{
        const p=this.pad;if(p?.id!==e.pointerId)return;
        p.dx=e.clientX-p.left-p.x;
        if(Math.abs(p.dx)>12)p.moved=true;
      });
      const up=e=>{
        const p=this.pad;if(p?.id!==e.pointerId)return;
        if(e.type==='pointerup'&&G.Storage.data.tap&&!p.moved) this.tap=p.x+game.state.cameraX;
        this.pad=null;
      };
      for(const k of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(k,up);
      const key=(e,v)=>{
        if(['ArrowLeft','KeyA'].includes(e.code))this.left=v;
        if(['ArrowRight','KeyD'].includes(e.code))this.right=v;
      };
      window.addEventListener('keydown',e=>key(e,1));
      window.addEventListener('keyup',e=>key(e,0));
      window.addEventListener('blur',()=>this.reset());
    }
    reset(){this.left=this.right=0; this.pad=this.tap=null;}
    consumeTap(){const x=this.tap;this.tap=null;return x;}
    getAxis(dt){
      const p=this.pad;
      if(this.right||this.left)return this.right-this.left;
      if(!p||G.Storage.data.tap)return 0;
      p.time+=dt;
      if(p.moved)return Math.sign(p.dx)*Math.max(0,Math.min(1,(Math.abs(p.dx)-12)/36));
      return p.time>=.25?(p.x<this.game.renderer.width/2?-1:1):0;
    }
  };
})(window.BonfireGame);