(function(){
  // Global namespace
  window.App = window.App || {};

  // Utility functions
  window.App.Util = {
    uid: function(prefix){
      const p = prefix || 'id';
      return p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
    },
    clamp: function(v, min, max){ return Math.min(max, Math.max(min, v)); },
    rad: function(deg){ return deg * Math.PI / 180; },
    deg: function(rad){ return rad * 180 / Math.PI; },
    // Rotate a point (px,py) around (cx,cy) by angle in degrees
    rotatePoint: function(px, py, cx, cy, angleDeg){
      const a = this.rad(angleDeg);
      const cos = Math.cos(a), sin = Math.sin(a);
      const dx = px - cx, dy = py - cy;
      return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
    },
    // Inverse rotate a point to object local space
    inverseRotatePoint: function(px, py, cx, cy, angleDeg){
      return this.rotatePoint(px, py, cx, cy, -angleDeg);
    },
    // Check if point is inside an axis-aligned rect
    pointInRect: function(px, py, rx, ry, rw, rh){
      return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
    },
    // Approximate star path points for drawing
    starPoints: function(cx, cy, spikes, outerR, innerR){
      const pts = [];
      let rot = Math.PI / 2 * 3;
      let x = cx, y = cy;
      const step = Math.PI / spikes;
      for (let i=0; i<spikes; i++) {
        x = cx + Math.cos(rot) * outerR; y = cy + Math.sin(rot) * outerR; pts.push({x,y}); rot += step;
        x = cx + Math.cos(rot) * innerR; y = cy + Math.sin(rot) * innerR; pts.push({x,y}); rot += step;
      }
      return pts;
    },
    // Download a data URL as a file
    downloadDataURL: function(dataURL, filename){
      const a = document.createElement('a');
      a.href = dataURL; a.download = filename || 'sticker.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    },
    // Deep clone simple JSON data
    clone: function(obj){ return JSON.parse(JSON.stringify(obj)); }
  };

  // Local storage wrapper
  window.App.Store = {
    key: 'stickerDesignerProject',
    save: function(state){
      try {
        const data = { savedAt: Date.now(), project: state };
        localStorage.setItem(this.key, JSON.stringify(data));
        return true;
      } catch (e) { console.error('Store.save failed', e); return false; }
    },
    load: function(){
      try {
        const raw = localStorage.getItem(this.key);
        if (!raw) return null;
        const data = JSON.parse(raw);
        return data && data.project ? data.project : null;
      } catch (e) { console.error('Store.load failed', e); return null; }
    },
    clear: function(){ try { localStorage.removeItem(this.key); } catch (e) {} }
  };

  // History manager
  window.App.History = (function(){
    const stack = []; const future = [];
    function clone(s){ return window.App.Util.clone(s); }
    return {
      reset(){ stack.length = 0; future.length = 0; },
      push(state){
        try { stack.push(clone(state)); } catch(e){ console.error('History.push', e); }
      },
      undo(current){
        // Need at least two snapshots: previous and current
        if (stack.length < 2) return null;
        try {
          future.push(clone(current));
          stack.pop(); // discard current
          const prev = stack[stack.length - 1];
          return clone(prev);
        } catch(e){ console.error('History.undo', e); return null; }
      },
      redo(current){
        if (future.length === 0) return null;
        try {
          const next = clone(future.pop());
          // next becomes current; keep invariant that stack top === current
          stack.push(clone(next));
          return next;
        } catch(e){ console.error('History.redo', e); return null; }
      },
      canUndo(){ return stack.length > 1; },
      canRedo(){ return future.length > 0; }
    };
  })();
})();
