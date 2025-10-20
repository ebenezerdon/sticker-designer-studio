(function($){
  // Ensure namespace
  window.App = window.App || {};

  // Application state and core methods
  const U = window.App.Util;
  const Store = window.App.Store;
  const History = window.App.History;

  const defaults = {
    width: 1024,
    height: 1024,
    background: { type: 'transparent', color: '#ffffff' },
    objects: [],
    selectedId: null,
    zoom: 1,
    showGrid: true,
    snap: true
  };

  // Drawing helpers
  function drawShape(ctx, obj){
    ctx.save();
    const cx = obj.x + obj.w/2, cy = obj.y + obj.h/2;
    ctx.translate(cx, cy);
    ctx.rotate(U.rad(obj.rotation || 0));
    ctx.globalAlpha = (obj.opacity || 1);
    ctx.fillStyle = obj.fill || '#111111';
    ctx.strokeStyle = obj.stroke || '#000000';
    ctx.lineWidth = obj.strokeWidth || 0;

    const w = obj.w, h = obj.h;

    ctx.beginPath();
    if (obj.type === 'rect') {
      const r = Math.min(24, Math.min(w, h)/4);
      const x = -w/2, y = -h/2;
      // rounded rect
      ctx.moveTo(x+r, y);
      ctx.arcTo(x+w, y, x+w, y+h, r);
      ctx.arcTo(x+w, y+h, x, y+h, r);
      ctx.arcTo(x, y+h, x, y, r);
      ctx.arcTo(x, y, x+w, y, r);
      ctx.closePath();
    } else if (obj.type === 'circle') {
      ctx.ellipse(0, 0, w/2, h/2, 0, 0, Math.PI*2);
    } else if (obj.type === 'star') {
      const outerR = Math.min(w, h)/2;
      const innerR = outerR/2.5;
      const pts = U.starPoints(0, 0, 5, outerR, innerR);
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i=1;i<pts.length;i++){ ctx.lineTo(pts[i].x, pts[i].y); }
      ctx.closePath();
    } else if (obj.type === 'heart') {
      // Approximate heart path within w,h
      const x = -w/2, y = -h/2;
      ctx.moveTo(x + w/2, y + h);
      ctx.bezierCurveTo(x - w*0.2, y + h*0.6, x + w*0.1, y + h*0.2, x + w*0.5, y + h*0.35);
      ctx.bezierCurveTo(x + w*0.9, y + h*0.2, x + w*1.2, y + h*0.6, x + w/2, y + h);
      ctx.closePath();
    }

    if (obj.fill) ctx.fill();
    if (obj.strokeWidth > 0) ctx.stroke();

    ctx.restore();
  }

  function drawText(ctx, obj){
    ctx.save();
    const cx = obj.x + obj.w/2, cy = obj.y + obj.h/2;
    ctx.translate(cx, cy);
    ctx.rotate(U.rad(obj.rotation || 0));
    ctx.globalAlpha = (obj.opacity || 1);
    ctx.fillStyle = obj.fill || '#111111';
    ctx.strokeStyle = obj.stroke || '#000000';
    ctx.lineWidth = obj.strokeWidth || 0;

    const fontStyle = `${obj.italic ? 'italic ' : ''}${obj.bold ? 'bold ' : ''}${obj.fontSize || 120}px ${obj.fontFamily || 'Inter, ui-sans-serif, system-ui'}`;
    ctx.font = fontStyle;
    ctx.textAlign = obj.align || 'center';
    ctx.textBaseline = 'middle';

    const text = obj.text || 'Text';
    if (obj.strokeWidth > 0) ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);

    ctx.restore();
  }

  function drawImage(ctx, obj){
    if (!obj._img) return; // not loaded yet
    ctx.save();
    const cx = obj.x + obj.w/2, cy = obj.y + obj.h/2;
    ctx.translate(cx, cy);
    ctx.rotate(U.rad(obj.rotation || 0));
    ctx.globalAlpha = (obj.opacity || 1);
    ctx.drawImage(obj._img, -obj.w/2, -obj.h/2, obj.w, obj.h);
    ctx.restore();
  }

  function drawSelection(ctx, obj, zoom){
    ctx.save();
    const cx = obj.x + obj.w/2, cy = obj.y + obj.h/2;
    ctx.translate(cx, cy);
    ctx.rotate(U.rad(obj.rotation || 0));

    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.strokeRect(-obj.w/2, -obj.h/2, obj.w, obj.h);

    // handles
    const s = 8 / zoom; // size
    const pts = [
      {x:-obj.w/2, y:-obj.h/2, c:'nw'}, {x:obj.w/2, y:-obj.h/2, c:'ne'},
      {x:obj.w/2, y:obj.h/2, c:'se'}, {x:-obj.w/2, y:obj.h/2, c:'sw'}
    ];
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#10b981';
    ctx.setLineDash([]);
    pts.forEach(p=>{ ctx.beginPath(); ctx.rect(p.x - s/2, p.y - s/2, s, s); ctx.fill(); ctx.stroke(); });

    ctx.restore();
  }

  function withinObject(obj, x, y){
    // transform point to object's local coordinates (inverse rotate)
    const cx = obj.x + obj.w/2, cy = obj.y + obj.h/2;
    const local = U.inverseRotatePoint(x, y, cx, cy, obj.rotation || 0);
    const px = local.x, py = local.y;
    const hit = (function(){
      if (obj.kind === 'text') {
        // approximate bounds as rect
        return U.pointInRect(px, py, obj.x, obj.y, obj.w, obj.h);
      } else if (obj.kind === 'image') {
        return U.pointInRect(px, py, obj.x, obj.y, obj.w, obj.h);
      } else {
        return U.pointInRect(px, py, obj.x, obj.y, obj.w, obj.h);
      }
    })();
    return hit;
  }

  function handleHit(obj, x, y, zoom){
    // returns handle code or null; handles at corners after transforming point to local space
    const cx = obj.x + obj.w/2, cy = obj.y + obj.h/2;
    const local = U.inverseRotatePoint(x, y, cx, cy, obj.rotation || 0);
    const px = local.x - obj.x - obj.w/2; // local center coords
    const py = local.y - obj.y - obj.h/2;
    const halfW = obj.w/2, halfH = obj.h/2;
    const hs = 10 / zoom; // hit size
    function near(ax, ay){ return Math.abs(px - ax) <= hs && Math.abs(py - ay) <= hs; }
    if (near(-halfW, -halfH)) return 'nw';
    if (near( halfW, -halfH)) return 'ne';
    if (near( halfW,  halfH)) return 'se';
    if (near(-halfW,  halfH)) return 'sw';
    return null;
  }

  // App public API
  window.App.state = window.App.state || U.clone(defaults);
  window.App.ctx = null;
  window.App.canvas = null;

  window.App.init = function(){
    const $canvas = $('#design-canvas');
    const canvas = $canvas.get(0);
    window.App.canvas = canvas;
    window.App.ctx = canvas.getContext('2d');

    // Restore project if present
    const saved = Store.load();
    if (saved) {
      window.App.state = Object.assign({}, U.clone(defaults), saved);
      $('#canvasSize').val(String(saved.width || 1024));
      $('#backgroundType').val(saved.background?.type || 'transparent');
      $('#backgroundColor').val(saved.background?.color || '#ffffff');
      $('#gridToggle').prop('checked', !!saved.showGrid);
      $('#snapToggle').prop('checked', !!saved.snap);
      $('#zoom').val(String(Math.round((saved.zoom || 1)*100)));
      $('#zoomLabel').text(`${Math.round((saved.zoom || 1)*100)}%`);
    } else {
      window.App.state = U.clone(defaults);
    }

    // Set initial canvas and stage size
    resizeStage();

    // Bind UI events
    bindToolbar();
    bindCanvasInteractions();
    bindProperties();
    bindProjectControls();

    // Initialize history baseline after setup
    History.reset();
    History.push(window.App.state);

    updateHistoryButtons();
    updateCounters();
    setStatus('Ready');
  };

  window.App.render = function(){
    const ctx = window.App.ctx; const canvas = window.App.canvas; const S = window.App.state;
    if (!ctx || !canvas) return;

    // Clear canvas
    ctx.clearRect(0,0,canvas.width, canvas.height);

    // Background
    if (S.background.type === 'color'){
      ctx.save();
      ctx.fillStyle = S.background.color || '#ffffff';
      ctx.fillRect(0,0,canvas.width, canvas.height);
      ctx.restore();
    }

    // Grid
    if (S.showGrid) drawGrid(ctx, canvas.width, canvas.height, 32);

    // Draw objects in order
    S.objects.forEach(obj => {
      if (obj.kind === 'shape') drawShape(ctx, obj);
      else if (obj.kind === 'text') drawText(ctx, obj);
      else if (obj.kind === 'image') drawImage(ctx, obj);
    });

    // Selection overlay
    const sel = getSelected();
    if (sel) drawSelection(ctx, sel, S.zoom);
  };

  // Internal helpers and bindings
  function drawGrid(ctx, w, h, size){
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    ctx.lineWidth = 1 / (window.App.state.zoom || 1);
    for (let x = 0; x <= w; x += size) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += size) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.restore();
  }

  function resizeStage(){
    const S = window.App.state; const $stage = $('#canvasStage'); const $wrap = $('#canvasWrap');
    const zoom = S.zoom || 1;
    const size = S.width;
    const cssSize = Math.max(256, Math.round(size * zoom));
    $stage.css({ width: cssSize + 'px', height: cssSize + 'px' });

    // Adjust canvas for device pixel ratio for crisp rendering
    const dpr = window.devicePixelRatio || 1;
    const canvas = window.App.canvas; const ctx = window.App.ctx;
    canvas.width = size * dpr; canvas.height = size * dpr;
    $(canvas).css({ width: cssSize + 'px', height: cssSize + 'px' });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setStatus(msg){ $('#statusMsg').text(msg); }

  function updateCounters(){
    const S = window.App.state;
    $('#layerCount').text(S.objects.length);
    $('#objectCount').text(S.objects.length);
    $('#propType').text(getSelected() ? getSelected().type || getSelected().kind : 'None');
  }

  function updateHistoryButtons(){
    const canU = History.canUndo();
    const canR = History.canRedo();
    $('#undo').prop('disabled', !canU).attr('aria-disabled', !canU);
    $('#redo').prop('disabled', !canR).attr('aria-disabled', !canR);
  }

  function getSelected(){
    const S = window.App.state; if (!S.selectedId) return null;
    return S.objects.find(o => o.id === S.selectedId) || null;
  }

  function selectObject(id){
    window.App.state.selectedId = id;
    reflectSelectionToUI();
    window.App.render();
  }

  function reflectSelectionToUI(){
    const obj = getSelected();
    const $w = $('#workspace');
    if (!obj){
      $w.addClass('props-hidden');
      $('#textProps').addClass('hidden');
      return;
    }
    $w.removeClass('props-hidden');
    $('#fillColor').val(obj.fill || '#111111');
    $('#strokeColor').val(obj.stroke || '#000000');
    $('#strokeWidth').val(obj.strokeWidth || 0);
    $('#opacity').val(Math.round((obj.opacity || 1) * 100));
    $('#rotation').val(Math.round(obj.rotation || 0));
    $('#posX').val(Math.round(obj.x));
    $('#posY').val(Math.round(obj.y));
    $('#size').val(Math.round(Math.max(obj.w, obj.h)));

    if (obj.kind === 'text'){
      $('#textProps').removeClass('hidden');
      $('#textValue').val(obj.text || 'Text');
      $('#fontFamily').val(obj.fontFamily || "Inter, ui-sans-serif, system-ui");
      $('#fontSize').val(obj.fontSize || 120);
      $('#textAlign').val(obj.align || 'center');
    } else {
      $('#textProps').addClass('hidden');
    }

    updateCounters();
  }

  function addShape(type){
    const S = window.App.state;
    const id = U.uid('obj');
    // Size shapes relative to canvas for sensible defaults
    const size = Math.round(U.clamp(S.width * 0.18, 96, 320));
    const base = { id, kind:'shape', type, x: S.width/2 - size/2, y: S.height/2 - size/2, w: size, h: size, rotation: 0, fill:'#111111', stroke:'#000000', strokeWidth:0, opacity:1 };
    if (type === 'circle') { base.w = size; base.h = size; }
    if (type === 'heart') { base.w = Math.round(size * 1.1); base.h = size; }
    // Place near left edge and near the top for visibility
    base.x = 24;
    base.y = 24;
    S.objects.push(base);
    selectObject(id); commit('Add ' + type);
  }

  function addText(){
    const S = window.App.state;
    const id = U.uid('obj');
    const obj = { id, kind:'text', type:'text', text:'Your sticker', x: S.width/2 - 150, y: S.height/2 - 60, w: 300, h: 120, rotation:0, fill:'#111111', stroke:'#000000', strokeWidth:0, opacity:1, fontFamily:"Inter, ui-sans-serif, system-ui", fontSize:120, align:'center', bold:false, italic:false };
    S.objects.push(obj);
    selectObject(id); commit('Add text');
  }

  function addImageFromFile(file){
    const reader = new FileReader();
    reader.onload = function(){
      const src = reader.result;
      const img = new Image();
      img.onload = function(){
        const S = window.App.state; const id = U.uid('obj');
        const maxSide = 420; const ratio = Math.min(maxSide / img.width, maxSide / img.height, 1);
        const w = Math.max(64, Math.round(img.width * ratio));
        const h = Math.max(64, Math.round(img.height * ratio));
        const obj = { id, kind:'image', type:'image', x: S.width/2 - w/2, y: S.height/2 - h/2, w, h, rotation:0, opacity:1, _img: img, src };
        S.objects.push(obj);
        selectObject(id); commit('Add image');
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }

  function bindToolbar(){
    $('#tool-rect').on('click', function(){ addShape('rect'); });
    $('#tool-circle').on('click', function(){ addShape('circle'); });
    $('#tool-star').on('click', function(){ addShape('star'); });
    $('#tool-heart').on('click', function(){ addShape('heart'); });
    $('#tool-text').on('click', function(){ addText(); });
    $('#tool-image').on('change', function(e){ const f = e.target.files && e.target.files[0]; if (f) addImageFromFile(f); $(this).val(''); });

    // Templates
    $('#tpl-badge').on('click', function(){
      const S = window.App.state; S.objects.length = 0;
      S.background = { type:'color', color:'#fffdf5' };
      S.showGrid = true; $('#backgroundType').val('color'); $('#backgroundColor').val('#fffdf5');
      addShape('circle'); const a = getSelected(); a.fill = '#0ea5e9'; a.stroke = '#0284c7'; a.strokeWidth = 12; a.w = a.h = 600; a.x = 212; a.y = 212;
      addText(); const t = getSelected(); t.text = 'BADGE'; t.fontSize = 200; t.fill = '#ffffff'; t.strokeWidth = 0; t.y = 430; t.x = 212; t.w = 600; t.h = 240;
      commit('Template badge');
    });
    $('#tpl-sale').on('click', function(){
      const S = window.App.state; S.objects.length = 0; S.background = { type:'transparent', color:'#ffffff' }; $('#backgroundType').val('transparent');
      addShape('star'); const s = getSelected(); s.fill = '#f97316'; s.stroke = '#ea580c'; s.strokeWidth = 10; s.w = s.h = 700; s.x = 162; s.y = 162;
      addText(); const t = getSelected(); t.text = 'SALE!'; t.fontSize = 220; t.fill = '#111111'; t.strokeWidth = 0; t.y = 420; t.x = 162; t.w = 700; t.h = 260;
      commit('Template sale');
    });
    $('#tpl-quote').on('click', function(){
      const S = window.App.state; S.objects.length = 0; S.background = { type:'color', color:'#f0fdf4' }; $('#backgroundType').val('color'); $('#backgroundColor').val('#f0fdf4');
      addShape('rect'); const r = getSelected(); r.fill = '#10b981'; r.stroke = '#059669'; r.strokeWidth = 10; r.w = 840; r.h = 600; r.x = 92; r.y = 212; r.rotation = -2;
      addText(); const t = getSelected(); t.text = 'Stay kind.'; t.fontFamily = "'Playfair Display', serif"; t.fontSize = 180; t.fill = '#ffffff'; t.w = 800; t.h = 240; t.x = 112; t.y = 390;
      commit('Template quote');
    });
    $('#tpl-logo').on('click', function(){
      const S = window.App.state; S.objects.length = 0; S.background = { type:'transparent', color:'#ffffff' }; $('#backgroundType').val('transparent');
      addShape('circle'); const c = getSelected(); c.fill = '#0ea5e9'; c.stroke = '#ffffff'; c.strokeWidth = 24; c.w = c.h = 820; c.x = 102; c.y = 102;
      addText(); const t = getSelected(); t.text = 'LOGO'; t.fontSize = 200; t.fill = '#ffffff'; t.w = 800; t.h = 280; t.x = 112; t.y = 372; t.bold = true;
      commit('Template logo');
    });
  }

  function bindProperties(){
    $('#fillColor').on('input', function(){ const o = getSelected(); if (!o) return; o.fill = $(this).val(); commit('Fill change', false); });
    $('#strokeColor').on('input', function(){ const o = getSelected(); if (!o) return; o.stroke = $(this).val(); commit('Stroke color change', false); });
    $('#strokeWidth').on('change input', function(){ const o = getSelected(); if (!o) return; o.strokeWidth = parseFloat($(this).val())||0; commit('Stroke width change', false); });
    $('#opacity').on('input', function(){ const o = getSelected(); if (!o) return; o.opacity = (parseInt($(this).val(),10)||100)/100; commit('Opacity change', false); });
    $('#rotation').on('input', function(){ const o = getSelected(); if (!o) return; o.rotation = parseInt($(this).val(),10)||0; commit('Rotation change', false); });
    $('#posX').on('change', function(){ const o = getSelected(); if (!o) return; o.x = parseInt($(this).val(),10)||0; commit('PosX change', false); });
    $('#posY').on('change', function(){ const o = getSelected(); if (!o) return; o.y = parseInt($(this).val(),10)||0; commit('PosY change', false); });
    $('#size').on('change', function(){ const o = getSelected(); if (!o) return; const val = Math.max(10, parseInt($(this).val(),10)||10); const keepAspect = true; if (keepAspect) { o.w = val; o.h = val; } else { o.w = val; } commit('Size change', false); });

    // Text props
    $('#textValue').on('input', function(){ const o = getSelected(); if (!o) return; o.text = $(this).val(); commit('Text change', false); });
    $('#fontFamily').on('change', function(){ const o = getSelected(); if (!o) return; o.fontFamily = $(this).val(); commit('Font change', false); });
    $('#fontSize').on('change input', function(){ const o = getSelected(); if (!o) return; o.fontSize = parseInt($(this).val(),10)||120; o.h = Math.max(60, Math.round(o.fontSize*1.2)); commit('Font size change', false); });
    $('#textAlign').on('change', function(){ const o = getSelected(); if (!o) return; o.align = $(this).val(); commit('Align change', false); });
    $('#textBold').on('click', function(){ const o = getSelected(); if (!o) return; o.bold = !o.bold; commit('Bold toggle'); });
    $('#textItalic').on('click', function(){ const o = getSelected(); if (!o) return; o.italic = !o.italic; commit('Italic toggle'); });

    // Canvas controls
    $('#canvasSize').on('change', function(){ const v = parseInt($(this).val(),10)||1024; window.App.state.width = v; window.App.state.height = v; resizeStage(); commit('Canvas size'); });
    $('#backgroundType').on('change', function(){ window.App.state.background.type = $(this).val(); commit('BG type'); });
    $('#backgroundColor').on('input', function(){ window.App.state.background.color = $(this).val(); commit('BG color', false); });
    $('#gridToggle').on('change', function(){ window.App.state.showGrid = $(this).is(':checked'); commit('Grid toggle', false); });
    $('#snapToggle').on('change', function(){ window.App.state.snap = $(this).is(':checked'); commit('Snap toggle'); });
    $('#zoom').on('input', function(){ const v = (parseInt($(this).val(),10)||100)/100; window.App.state.zoom = U.clamp(v, 0.25, 2); $('#zoomLabel').text(Math.round(v*100)+'%'); resizeStage(); window.App.render(); Store.save(window.App.state); });
  }

  function bindProjectControls(){
    $('#newProject').on('click', function(){ if (!confirm('Start a new project? Unsaved changes will be replaced.')) return; window.App.state = U.clone(defaults); $('#canvasSize').val('1024'); $('#backgroundType').val('transparent'); $('#backgroundColor').val('#ffffff'); $('#gridToggle').prop('checked', true); $('#snapToggle').prop('checked', true); $('#zoom').val('100'); $('#zoomLabel').text('100%'); resizeStage(); History.reset(); History.push(window.App.state); commit('New', false); });
    $('#saveProject').on('click', function(){ const ok = Store.save(window.App.state); setStatus(ok ? 'Saved locally' : 'Save failed'); });
    $('#openProject').on('click', function(){ const s = Store.load(); if (!s){ alert('No saved project found.'); return; } window.App.state = Object.assign({}, U.clone(defaults), s); reflectSelectionToUI(); resizeStage(); window.App.render(); updateCounters(); History.reset(); History.push(window.App.state); setStatus('Opened saved project'); });
 updateHistoryButtons();
    $('#exportPng').on('click', function(){ exportPNG($('#exportBgToggle').is(':checked')); });

    $(document).on('keydown', function(e){
      const S = window.App.state; const sel = getSelected();
      const cmd = e.metaKey || e.ctrlKey;
      // Undo
      if (cmd && e.key.toLowerCase() === 'z'){
        e.preventDefault();
        const prev = History.undo(S);
        if (prev){
          window.App.state = prev;
          // Restore image bitmaps if they were stripped from history/localStorage
          (window.App.state.objects||[]).forEach(o => {
            if (o.kind === 'image' && o.src && !o._img) {
              const img = new Image(); img.src = o.src; o._img = img; img.onload = function(){ window.App.render(); };
            }
          });
          reflectSelectionToUI(); resizeStage(); window.App.render(); setStatus('Undo');
          updateHistoryButtons();
        }
      }
      // Redo via Shift+Z (common on macOS)
      if (cmd && e.shiftKey && e.key.toLowerCase() === 'z'){
        e.preventDefault();
        const next = History.redo(S);
        if (next){
          window.App.state = next;
          (window.App.state.objects||[]).forEach(o => {
            if (o.kind === 'image' && o.src && !o._img) {
              const img = new Image(); img.src = o.src; o._img = img; img.onload = function(){ window.App.render(); };
            }
          });
          reflectSelectionToUI(); resizeStage(); window.App.render(); setStatus('Redo');
          updateHistoryButtons();
        }
      }
      // Redo via Y (common on Windows/Linux)
      if (cmd && e.key.toLowerCase() === 'y'){
        e.preventDefault();
        const next = History.redo(S);
        if (next){
          window.App.state = next;
          (window.App.state.objects||[]).forEach(o => {
            if (o.kind === 'image' && o.src && !o._img) {
              const img = new Image(); img.src = o.src; o._img = img; img.onload = function(){ window.App.render(); };
            }
          });
          reflectSelectionToUI(); resizeStage(); window.App.render(); setStatus('Redo');
          updateHistoryButtons();
        }
      }
      if (sel && !cmd){
        let moved = false; const step = 2;
        if (e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); deleteSelected(); return; }
        if (e.key === 'ArrowLeft'){ sel.x -= step; moved = true; }
        if (e.key === 'ArrowRight'){ sel.x += step; moved = true; }
        if (e.key === 'ArrowUp'){ sel.y -= step; moved = true; }
        if (e.key === 'ArrowDown'){ sel.y += step; moved = true; }
        if (moved){ commit('Nudge', false); $('#posX').val(Math.round(sel.x)); $('#posY').val(Math.round(sel.y)); }
      }
    });

    $('#bringForward').on('click', function(){ reorderSelected(1); });
    $('#sendBackward').on('click', function(){ reorderSelected(-1); });
    $('#duplicate').on('click', function(){ duplicateSelected(); });
    $('#delete').on('click', function(){ deleteSelected(); });
    $('#toggleFocus').on('click', function(){ const $w = $('#workspace'); $w.toggleClass('wide'); setTimeout(function(){ resizeStage(); window.App.render(); }, 0); });

    $('#undo').on('click', function(){
      const S = window.App.state;
      const prev = History.undo(S);
      if (prev){
        window.App.state = prev;
        (window.App.state.objects||[]).forEach(o => {
          if (o.kind === 'image' && o.src && !o._img) {
            const img = new Image(); img.src = o.src; o._img = img; img.onload = function(){ window.App.render(); };
          }
        });
        reflectSelectionToUI(); resizeStage(); window.App.render(); setStatus('Undo');
      }
      updateHistoryButtons();
    });

    $('#redo').on('click', function(){
      const S = window.App.state;
      const next = History.redo(S);
      if (next){
        window.App.state = next;
        (window.App.state.objects||[]).forEach(o => {
          if (o.kind === 'image' && o.src && !o._img) {
            const img = new Image(); img.src = o.src; o._img = img; img.onload = function(){ window.App.render(); };
          }
        });
        reflectSelectionToUI(); resizeStage(); window.App.render(); setStatus('Redo');
      }
      updateHistoryButtons();
    });
  }

  function bindCanvasInteractions(){
    const $canvas = $('#design-canvas');
    let dragging = false; let resizing = false; let handle = null; let start = {x:0,y:0}; let orig = null;

    function toCanvasCoords(e){
      const rect = $canvas.get(0).getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const S = window.App.state; const zoom = S.zoom || 1;
      // Map from CSS pixels to logical canvas units (independent of DPR). DPR is handled via ctx.setTransform.
      const scale = 1 / zoom;
      return { x: x * scale, y: y * scale };
    }

    $canvas.on('mousedown', function(e){
      e.preventDefault();
      const p = toCanvasCoords(e);
      const S = window.App.state; const zoom = S.zoom || 1;
      // Check handles first
      const sel = getSelected();
      if (sel){
        const h = handleHit(sel, p.x, p.y, zoom);
        if (h){ dragging = false; resizing = true; handle = h; start = p; orig = U.clone(sel); return; }
      }
      // Hit test objects from top to bottom
      for (let i = S.objects.length - 1; i >= 0; i--) {
        const obj = S.objects[i];
        if (withinObject(obj, p.x, p.y)){
          selectObject(obj.id);
          dragging = true; resizing = false; handle = null; start = p; orig = { x: obj.x, y: obj.y, w: obj.w, h: obj.h };
          return;
        }
      }
      // Clicked empty space
      selectObject(null);
    });

    $(window).on('mousemove', function(e){
      if (!dragging && !resizing) return;
      const p = toCanvasCoords(e);
      const S = window.App.state; const obj = getSelected(); if (!obj) return;
      const snap = S.snap;
      if (dragging){
        const dx = p.x - start.x, dy = p.y - start.y;
        obj.x = orig.x + dx; obj.y = orig.y + dy;
        if (snap){ obj.x = Math.round(obj.x / 4) * 4; obj.y = Math.round(obj.y / 4) * 4; }
        $('#posX').val(Math.round(obj.x)); $('#posY').val(Math.round(obj.y));
        window.App.render();
      } else if (resizing){
        const dx = p.x - start.x, dy = p.y - start.y;
        // Rotate delta into object's local axes
        const center = { x: orig.x + orig.w/2, y: orig.y + orig.h/2 };
        const localStart = U.inverseRotatePoint(start.x, start.y, center.x, center.y, obj.rotation||0);
        const localP = U.inverseRotatePoint(p.x, p.y, center.x, center.y, obj.rotation||0);
        const ldx = localP.x - localStart.x; const ldy = localP.y - localStart.y;
        let w = orig.w, h = orig.h, x = orig.x, y = orig.y;
        const keep = e.shiftKey;
        if (handle === 'se'){ w = orig.w + ldx; h = orig.h + ldy; }
        if (handle === 'ne'){ w = orig.w + ldx; h = orig.h - ldy; y = orig.y + (orig.h - h); }
        if (handle === 'sw'){ w = orig.w - ldx; x = orig.x + (orig.w - w); h = orig.h + ldy; }
        if (handle === 'nw'){ w = orig.w - ldx; x = orig.x + (orig.w - w); h = orig.h - ldy; y = orig.y + (orig.h - h); }
        w = Math.max(10, w); h = Math.max(10, h);
        if (keep){ const s = Math.max(w, h); w = s; h = s; if (handle==='ne'||handle==='nw') y = center.y - h/2; if (handle==='sw'||handle==='nw') x = center.x - w/2; }
        obj.w = w; obj.h = h; obj.x = x; obj.y = y;
        $('#size').val(Math.round(Math.max(obj.w, obj.h)));
        window.App.render();
      }
    });

    $(window).on('mouseup', function(){
      if (dragging || resizing){ commit(dragging ? 'Move' : 'Resize'); }
      dragging = false; resizing = false; handle = null; orig = null;
    });

    // Layer reorder/delete/duplicate via buttons
  }

  function reorderSelected(direction){
    const S = window.App.state; const sel = getSelected(); if (!sel) return;
    const idx = S.objects.findIndex(o => o.id === sel.id);
    const newIdx = U.clamp(idx + direction, 0, S.objects.length - 1);
    if (newIdx === idx) return;
    S.objects.splice(idx, 1);
    S.objects.splice(newIdx, 0, sel);
    commit('Reorder');
  }

  function duplicateSelected(){
    const S = window.App.state; const sel = getSelected(); if (!sel) return;
    const copy = U.clone(sel); copy.id = U.uid('obj'); copy.x += 20; copy.y += 20;
    if (copy.kind === 'image' && sel.src){ const img = new Image(); img.src = sel.src; copy._img = img; }
    S.objects.push(copy); selectObject(copy.id); commit('Duplicate');
  }

  function deleteSelected(){
    const S = window.App.state; const sel = getSelected(); if (!sel) return;
    S.objects = S.objects.filter(o => o.id !== sel.id);
    S.selectedId = null; commit('Delete');
  }

  function commit(label, saveHistory){
    // saveHistory undefined defaults to true
    const doHist = saveHistory !== false;
    if (doHist) History.push(window.App.state);
    Store.save(window.App.state);
    reflectSelectionToUI(); updateCounters(); window.App.render(); setStatus(label || 'Updated');
 updateHistoryButtons();
  }

  function exportPNG(includeBg){
    const S = window.App.state; const size = S.width; const scale = 2; // high-res export
    const dpr = window.devicePixelRatio || 1;
    const off = document.createElement('canvas'); off.width = size * scale; off.height = size * scale;
    const ctx = off.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // Background
    if (includeBg && S.background.type === 'color'){
      ctx.fillStyle = S.background.color || '#ffffff';
      ctx.fillRect(0,0,size,size);
    }

    // Draw objects
    S.objects.forEach(obj => {
      if (obj.kind === 'shape') drawShape(ctx, obj);
      else if (obj.kind === 'text') drawText(ctx, obj);
      else if (obj.kind === 'image') {
        if (!obj._img) { const img = new Image(); img.src = obj.src; obj._img = img; img.onload = function(){ window.App.render(); }; }
        drawImage(ctx, obj);
      }
    });

    const dataURL = off.toDataURL('image/png');
    U.downloadDataURL(dataURL, 'sticker.png');
  }

  // Expose functions if needed in future
  window.App.exportPNG = exportPNG;

})(jQuery);
