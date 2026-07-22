import { useState, useEffect, useRef, useCallback } from 'react';
import * as fabric from 'fabric';

export default function ImageEditor({ open, imageFile, onSave, onClose, tx }) {
  const canvasRef = useRef(null);
  const fabricCanvas = useRef(null);
  const fabricImage = useRef(null);
  const activeTextRef = useRef(null);
  const textColorRef = useRef('#ffffff');
  const textSizeRef = useRef(28);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [drawingMode, setDrawingMode] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [brushColor, setBrushColor] = useState('#ff0000');
  const [brushWidth, setBrushWidth] = useState(3);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textSize, setTextSize] = useState(28);
  const [saving, setSaving] = useState(false);

  useEffect(() => { textColorRef.current = textColor; }, [textColor]);
  useEffect(() => { textSizeRef.current = textSize; }, [textSize]);

  const getImageBounds = useCallback(() => {
    const img = fabricImage.current;
    if (!img) return null;
    const w = img.width * (img.scaleX || 1);
    const h = img.height * (img.scaleY || 1);
    return {
      left: img.left - w / 2,
      top: img.top - h / 2,
      right: img.left + w / 2,
      bottom: img.top + h / 2,
      width: w,
      height: h,
    };
  }, []);

  const fitImageToCanvas = useCallback((fc, img) => {
    const cw = fc.getWidth();
    const ch = fc.getHeight();
    const scale = Math.min(cw / img.width, ch / img.height) * 0.92;
    img.set({
      scaleX: scale,
      scaleY: scale,
      originX: 'center',
      originY: 'center',
    });
    fc.centerObject(img);
  }, []);

  const updateClipPath = useCallback(() => {
    const img = fabricImage.current;
    const fc = fabricCanvas.current;
    if (!img || !fc) return;
    const iw = img.width * img.scaleX;
    const ih = img.height * img.scaleY;
    const clipRect = new fabric.Rect({
      left: img.left,
      top: img.top,
      width: iw,
      height: ih,
      angle: img.angle,
      originX: img.originX || 'center',
      originY: img.originY || 'center',
      absolutePositioned: true,
    });
    fc.clipPath = clipRect;
    fc.requestRenderAll();
  }, []);

  const exitTextEditing = useCallback(() => {
    const fc = fabricCanvas.current;
    if (!fc) return;
    const active = fc.getActiveObject();
    if (active && (active.type === 'textbox' || active.type === 'i-text')) {
      active.exitEditing();
      fc.discardActiveObject();
      // Remove empty text objects
      if (!active.text || active.text.trim() === '') {
        fc.remove(active);
      }
      fc.requestRenderAll();
    }
    activeTextRef.current = null;
  }, []);

  // Init / destroy canvas
  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const container = canvasRef.current.parentElement;
    const modalContent = container?.parentElement;
    const isMobile = window.innerWidth < 640;

    // Calculate canvas size: use container dimensions but respect limits
    const maxW = isMobile ? Math.min(window.innerWidth - 32, 800) : 800;
    const toolbarH = isMobile ? 220 : 200; // estimate toolbar+header+footer height
    const maxH = isMobile ? window.innerHeight - toolbarH : Math.min(window.innerHeight - 260, 520);
    const cw = (container && container.clientWidth > 100)
      ? Math.min(container.clientWidth - (isMobile ? 0 : 32), maxW)
      : (isMobile ? window.innerWidth - 32 : 700);
    const ch = maxH > 300 ? maxH : 400;

    const w = Math.max(cw, 280);
    const h = Math.max(ch, 250);

    const fc = new fabric.Canvas(canvasRef.current, {
      width: w,
      height: h,
      backgroundColor: '#1a1a1a',
      preserveObjectStacking: true,
      isDrawingMode: false,
      selection: false,
      allowTouchScrolling: false,
    });
    fabricCanvas.current = fc;

    fc.freeDrawingBrush = new fabric.PencilBrush(fc);
    fc.freeDrawingBrush.color = brushColor;
    fc.freeDrawingBrush.width = brushWidth;

    if (imageFile) {
      const url = URL.createObjectURL(imageFile);
      fabric.Image.fromURL(url).then((img) => {
        fabricImage.current = img;
        fitImageToCanvas(fc, img);
        fc.add(img);
        img.set({ selectable: false, evented: false });
        updateClipPath();
        fc.requestRenderAll();
        URL.revokeObjectURL(url);
      }).catch(err => {
        console.error('Failed to load image:', err);
        URL.revokeObjectURL(url);
      });
    }

    return () => {
      fc.dispose();
      fabricCanvas.current = null;
      fabricImage.current = null;
      activeTextRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, imageFile]);

  // Apply transforms
  useEffect(() => {
    const fc = fabricCanvas.current;
    const img = fabricImage.current;
    if (!fc || !img) return;
    img.set({ flipX: flipH, flipY: flipV, angle: rotation });
    fitImageToCanvas(fc, img);
    updateClipPath();
    fc.requestRenderAll();
  }, [flipH, flipV, rotation, fitImageToCanvas, updateClipPath]);

  // Update brush
  useEffect(() => {
    const fc = fabricCanvas.current;
    if (!fc || !fc.freeDrawingBrush) return;
    fc.freeDrawingBrush.color = brushColor;
    fc.freeDrawingBrush.width = brushWidth;
  }, [brushColor, brushWidth]);

  // Handle drawing mode toggle
  useEffect(() => {
    const fc = fabricCanvas.current;
    if (!fc) return;
    if (drawingMode) {
      setTextMode(false);
      exitTextEditing();
      fc.isDrawingMode = true;
      fc.selection = false;
      const img = fabricImage.current;
      if (img) img.set({ selectable: false, evented: false });
      // Make text objects non-selectable while drawing
      fc.getObjects().forEach(obj => {
        if (obj.type === 'textbox' || obj.type === 'i-text') {
          obj.set({ selectable: false, evented: false });
        }
      });
    } else {
      fc.isDrawingMode = false;
    }
    fc.requestRenderAll();
  }, [drawingMode, exitTextEditing]);

  // Fix #1: 移动端文本编辑光标 & 键盘修复
  // 1) 注入 CSS 确保 Fabric hiddenTextarea 在 iOS 视口内，使键盘和光标正常工作
  // 2) 文本对象设置 cursorColor/cursorWidth 增强 canvas 光标可见性
  useEffect(() => {
    if (!textMode) return;
    const styleId = 'fabric-mobile-caret-fix';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    // Fabric.js 将 hiddenTextarea 放在 z-index: -999 / opacity: 0 / 1x1px
    // iOS Safari 对 opacity:0 或移出视口的 textarea 不弹出键盘、不渲染光标
    // 修复：保持 textarea 在视口内但透明不可见，保留 caret-color
    style.textContent = `
      textarea[data-fabric="textarea"],
      textarea[name="fabricTextarea"] {
        opacity: 1 !important;
        color: transparent !important;
        background: transparent !important;
        caret-color: #ff4081 !important;
        -webkit-text-fill-color: transparent !important;
        text-shadow: none !important;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        resize: none !important;
        padding: 0 !important;
        margin: 0 !important;
        line-height: 1 !important;
        white-space: pre !important;
        word-wrap: normal !important;
        overflow: hidden !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: 1px !important;
        height: 16px !important;
        font-size: 16px !important;
        z-index: 99999 !important;
        pointer-events: none !important;
        -webkit-user-select: text !important;
        user-select: text !important;
        -webkit-touch-callout: none !important;
      }
    `;
    document.head.appendChild(style);

    // 给所有已存在的 text 文本对象设置更明显的光标
    const fc = fabricCanvas.current;
    if (fc) {
      fc.getObjects().forEach(obj => {
        if (obj.type === 'textbox' || obj.type === 'i-text') {
          obj.set({
            cursorColor: '#ff4081',
            cursorWidth: 3,
            editable: true,
          });
        }
      });
      fc.requestRenderAll();
    }

    return () => {
      const el = document.getElementById(styleId);
      if (el) el.remove();
    };
  }, [textMode]);

  // Handle text mode toggle - direct in-place editing
  useEffect(() => {
    const fc = fabricCanvas.current;
    if (!fc) return;

    if (textMode) {
      setDrawingMode(false);
      fc.isDrawingMode = false;
      fc.selection = true;

      const img = fabricImage.current;
      if (img) img.set({ selectable: false, evented: false });

      // Make existing text selectable/editable
      fc.getObjects().forEach(obj => {
        if (obj.type === 'textbox') {
          obj.set({ selectable: true, evented: true, editable: true });
        }
      });

      // Click handler: click on image area → create Textbox and enter editing
      const handleMouseDown = (e) => {
        if (!fc) return;
        const pointer = fc.getPointer(e.e);
        const bounds = getImageBounds();
        if (!bounds) return;

        // If clicking on an existing text object, let Fabric handle it (enter editing on double-click)
        const active = fc.findTarget(e.e, false);
        if (active && (active.type === 'textbox')) {
          return;
        }

        // Check if click is within image bounds
        const x = pointer.x;
        const y = pointer.y;
        const withinImage = x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;

        if (!withinImage) {
          // Click outside image → exit any active text editing
          exitTextEditing();
          return;
        }

        // Exit any current editing first
        exitTextEditing();

        // Calculate available width from click point to right edge of image
        const availableWidth = Math.max(bounds.right - x, 50);
        // Ensure we don't exceed left edge (for wrapping width calculation)
        const maxWidth = Math.min(availableWidth, bounds.width);

        // Create Textbox at click position with auto-wrap
        const curColor = textColorRef.current;
        const curSize = textSizeRef.current;
        const textbox = new fabric.Textbox('', {
          left: x,
          top: y,
          fill: curColor,
          fontSize: curSize,
          fontFamily: 'system-ui, -apple-system, Arial, sans-serif',
          fontWeight: 'bold',
          selectable: true,
          editable: true,
          evented: true,
          originX: 'left',
          originY: 'top',
          width: maxWidth,
          splitByGrapheme: true,
          textAlign: 'left',
          paintFirst: 'fill',
          shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.6)', blur: curSize / 4, offsetX: 0, offsetY: 0 }),
          borderColor: '#FF0090',
          cornerColor: '#FF0090',
          cornerSize: 8,
          transparentCorners: false,
          // Fix #1: 移动端增强光标可见性 — 明确设置光标颜色与宽度
          cursorColor: '#ff4081',
          cursorWidth: 3,
          cursorDelay: 100,
        });

        fc.add(textbox);
        fc.setActiveObject(textbox);
        textbox.enterEditing();
        textbox.hiddenTextArea?.focus();
        activeTextRef.current = textbox;
        fc.requestRenderAll();
      };

      // Double-click existing text to edit
      const handleMouseDblClick = (e) => {
        const target = fc.findTarget(e.e, false);
        if (target && target.type === 'textbox') {
          target.enterEditing();
          target.hiddenTextArea?.focus();
          activeTextRef.current = target;
          fc.requestRenderAll();
        }
      };

      // Handle selection: clicking on text selects it, clicking empty area deselects
      const handleSelectionCreated = (e) => {
        const obj = e.selected?.[0];
        if (obj && obj.type === 'textbox') {
          // Keep text selected but don't auto-enter edit (wait for double-click or single click on empty spot creates new)
        }
      };

      // Monitor text changes to enforce wrapping within image bounds
      const handleTextChanged = () => {
        const active = fc.getActiveObject();
        if (active && active.type === 'textbox') {
          const bounds = getImageBounds();
          if (!bounds) return;
          // Dynamically adjust width if text box is moved near right edge
          const boxLeft = active.left;
          const availableWidth = Math.max(bounds.right - boxLeft, 50);
          if (active.width > availableWidth) {
            active.set('width', availableWidth);
          }
          // Also prevent text from going below image bottom
          const boxHeight = active.height || active.calcTextHeight();
          if (active.top + boxHeight > bounds.bottom) {
            // Could clamp or let it overflow slightly
          }
          fc.requestRenderAll();
        }
      };

      fc.on('mouse:down', handleMouseDown);
      fc.on('mouse:dblclick', handleMouseDblClick);
      fc.on('selection:created', handleSelectionCreated);
      fc.on('text:changed', handleTextChanged);

      // Handle clicks outside canvas (modal backdrop) → exit editing
      // This is handled by the modal's onClick which checks if target is backdrop

      return () => {
        fc.off('mouse:down', handleMouseDown);
        fc.off('mouse:dblclick', handleMouseDblClick);
        fc.off('selection:created', handleSelectionCreated);
        fc.off('text:changed', handleTextChanged);
        exitTextEditing();
        if (img) img.set({ selectable: true, evented: true });
        fc.getObjects().forEach(obj => {
          if (obj.type === 'textbox') {
            obj.set({ selectable: false, evented: false });
          }
        });
        fc.selection = false;
        fc.requestRenderAll();
      };
    } else {
      // Text mode off
      exitTextEditing();
      fc.selection = false;
      const img = fabricImage.current;
      if (img) img.set({ selectable: false, evented: false });
      fc.getObjects().forEach(obj => {
        if (obj.type === 'textbox') {
          obj.set({ selectable: false, evented: false });
        }
      });
      fc.discardActiveObject();
      fc.requestRenderAll();
    }
  }, [textMode, getImageBounds, exitTextEditing]);

  // Keyboard: Delete selected text in text mode
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      const fc = fabricCanvas.current;
      if (!fc || !textMode) return;
      const active = fc.getActiveObject();
      // If not editing text, Delete/Backspace removes selected text object
      if (active && active.type === 'textbox' && !active.isEditing) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          fc.remove(active);
          fc.discardActiveObject();
          fc.requestRenderAll();
          e.preventDefault();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, textMode]);

  // When text color/size changes during text mode, update active text object
  useEffect(() => {
    if (!textMode) return;
    const fc = fabricCanvas.current;
    if (!fc) return;
    // Don't auto-change existing texts - only apply to new ones
    // But if a text is being edited, update it live
    const active = fc.getActiveObject();
    if (active && active.type === 'textbox' && active.isEditing) {
      active.set({ fill: textColor, fontSize: textSize });
      active.set('shadow', new fabric.Shadow({ color: 'rgba(0,0,0,0.6)', blur: textSize / 4, offsetX: 0, offsetY: 0 }));
      fc.requestRenderAll();
    }
  }, [textColor, textSize, textMode]);

  const handleRotate = (deg) => {
    exitTextEditing();
    setRotation((r) => (r + deg) % 360);
  };

  const handleFlipH = () => { exitTextEditing(); setFlipH((h) => !h); };
  const handleFlipV = () => { exitTextEditing(); setFlipV((v) => !v); };

  const handleReset = () => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setDrawingMode(false);
    setTextMode(false);
    exitTextEditing();
    try {
      const img = fabricImage.current;
      const fc = fabricCanvas.current;
      if (img && fc) {
        fitImageToCanvas(fc, img);
        img.set({ flipX: false, flipY: false, angle: 0 });
        const objectsToRemove = fc.getObjects().filter(obj => obj !== img);
        objectsToRemove.forEach(obj => fc.remove(obj));
        fc.clipPath = null;
        updateClipPath();
        fc.discardActiveObject();
        fc.requestRenderAll();
      }
    } catch (err) {
      console.error('Reset failed:', err);
    }
  };

  const handleDeleteSelectedText = () => {
    const fc = fabricCanvas.current;
    if (!fc) return;
    const active = fc.getActiveObject();
    if (active && (active.type === 'textbox' || active.type === 'i-text')) {
      fc.remove(active);
      fc.discardActiveObject();
      fc.requestRenderAll();
    }
  };

  const handleSave = useCallback(async () => {
    const fc = fabricCanvas.current;
    if (!fc || !imageFile) return;
    setSaving(true);
    exitTextEditing();
    try {
      fc.isDrawingMode = false;
      fc.discardActiveObject();
      // Make all text objects non-selectable for clean export (hide selection handles)
      fc.getObjects().forEach(obj => {
        if (obj.type === 'textbox') {
          obj.set({ selectable: false, evented: false });
        }
      });
      fc.requestRenderAll();
      // Small delay to ensure rendering completes
      await new Promise(r => setTimeout(r, 100));

      const dataURL = fc.toDataURL({ format: 'png', quality: 0.92 });
      const res = await fetch(dataURL);
      const blob = await res.blob();
      const editedFile = new File([blob], imageFile.name || 'edited.png', {
        type: 'image/png',
        lastModified: Date.now(),
      });
      onSave(editedFile);
    } catch (e) {
      console.error('Save failed:', e);
    } finally {
      setSaving(false);
    }
  }, [imageFile, onSave, exitTextEditing]);

  const handleBackdropClick = (e) => {
    // If click is on backdrop (outside modal content), close
    if (e.target === e.currentTarget) {
      exitTextEditing();
      onClose();
    }
  };

  // Handle clicking outside canvas area inside the modal (e.g., toolbar area)
  const handleEditorAreaClick = (e) => {
    // If clicking outside canvas in text mode, exit text editing
    if (textMode && e.target.closest('canvas') === null) {
      // Check if click is within toolbar/footer controls (not canvas area)
      if (!e.target.closest('canvas')) {
        const fc = fabricCanvas.current;
        if (fc) {
          const active = fc.getActiveObject();
          if (active && (active.type === 'textbox')) {
            if (active.isEditing) {
              active.exitEditing();
              // Remove empty texts
              if (!active.text || active.text.trim() === '') {
                fc.remove(active);
              }
              fc.discardActiveObject();
              fc.requestRenderAll();
              activeTextRef.current = null;
            }
          }
        }
      }
    }
  };

  if (!open) return null;

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: isMobile ? '0' : '16px',
    }} onClick={handleBackdropClick} onContextMenu={(e) => e.preventDefault()}>
      <div style={{
        background: 'var(--s1)', border: isMobile ? 'none' : '1px solid var(--bd)',
        borderRadius: isMobile ? '0' : '18px',
        width: '100%', maxWidth: '860px',
        height: isMobile ? '100vh' : 'auto',
        maxHeight: isMobile ? '100vh' : '94vh',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: isMobile ? 'none' : '0 24px 80px rgba(0,0,0,0.7)',
      }} onClick={handleEditorAreaClick}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 20px', borderBottom: '1px solid var(--bd)',
          flexShrink: 0,
        }}>
          <div style={{ fontSize: '15px', fontWeight: '700' }}>
            {tx?.editImage || '編輯圖片'}
          </div>
          <button onClick={() => { exitTextEditing(); onClose(); }} style={{
            width: '32px', height: '32px', borderRadius: '50%',
            background: 'var(--s2)', border: '1px solid var(--bd)',
            color: 'var(--t1)', fontSize: '16px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>×</button>
        </div>

        {/* Canvas Area */}
        <div style={{
          flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '16px', overflow: 'auto', minHeight: '180px',
          cursor: textMode ? 'text' : drawingMode ? 'crosshair' : 'default',
          background: '#111',
        }}>
          <canvas ref={canvasRef} style={{
            borderRadius: '8px',
            cursor: textMode ? 'text' : drawingMode ? 'crosshair' : 'default',
          }} />
        </div>

        {/* Text mode hint */}
        {textMode && (
          <div style={{
            padding: '8px 20px', background: 'rgba(255,0,144,0.08)',
            borderTop: '1px solid rgba(255,0,144,0.15)',
            fontSize: '12px', color: 'var(--pink)', textAlign: 'center', fontWeight: 500,
          }}>
            💡 {tx?.textHint || '點擊圖片任意位置直接輸入文字 · 點擊圖片外區域完成編輯 · 雙擊已有文字可再次編輯 · Delete鍵刪除選中文字'}
          </div>
        )}

        {/* Toolbar */}
        <div style={{
          padding: '12px 20px', borderTop: '1px solid var(--bd)',
          display: 'flex', flexDirection: 'column', gap: '10px',
          overflowY: 'auto', flexShrink: 0, maxHeight: '40vh',
        }}>
          {/* Row 1: Transform + Tools */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <ToolBtn icon="↺" label={tx?.rotateLeft || '左轉'} onClick={() => handleRotate(-90)} />
            <ToolBtn icon="↻" label={tx?.rotateRight || '右轉'} onClick={() => handleRotate(90)} />
            <ToolBtn icon="⇔" label={tx?.flipH || '水平翻轉'} onClick={handleFlipH} active={flipH} />
            <ToolBtn icon="⇕" label={tx?.flipV || '垂直翻轉'} onClick={handleFlipV} active={flipV} />
            <ToolBtn icon="✎" label={tx?.draw || '塗鴉'} onClick={() => setDrawingMode(!drawingMode)} active={drawingMode} />
            <ToolBtn icon="T" label={tx?.text || '文字'} onClick={() => setTextMode(!textMode)} active={textMode} />
            {textMode && (
              <ToolBtn icon="🗑" label={tx?.deleteText || '刪除文字'} onClick={handleDeleteSelectedText} />
            )}
            <ToolBtn icon="↺" label={tx?.reset || '重置'} onClick={handleReset} />
          </div>

          {/* Drawing controls */}
          {drawingMode && (
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.brushColor || '畫筆'}:</label>
              <input type="color" value={brushColor} onChange={(e) => setBrushColor(e.target.value)}
                style={{ width: '30px', height: '24px', border: 'none', background: 'none', cursor: 'pointer' }} />
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.brushSize || '大小'}:</label>
              <input type="range" min="1" max="20" value={brushWidth} onChange={(e) => setBrushWidth(+e.target.value)}
                style={{ width: '80px', accentColor: 'var(--pink)', cursor: 'pointer' }} />
              <span style={{ fontSize: '10px', color: 'var(--t2)', width: '20px' }}>{brushWidth}</span>
            </div>
          )}

          {/* Text controls */}
          {textMode && (
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.textColor || '顏色'}:</label>
              <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)}
                style={{ width: '30px', height: '24px', border: 'none', background: 'none', cursor: 'pointer' }} />
              {/* Quick color presets */}
              {['#ffffff', '#ff0090', '#ff3b30', '#ffcc00', '#34c759', '#007aff', '#000000'].map(c => (
                <button key={c} onClick={() => setTextColor(c)} style={{
                  width: '22px', height: '22px', borderRadius: '50%', border: textColor === c ? '2px solid #fff' : '2px solid rgba(255,255,255,0.2)',
                  background: c, cursor: 'pointer', padding: 0,
                }} />
              ))}
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.textSize || '大小'}:</label>
              <input type="range" min="14" max="80" value={textSize} onChange={(e) => setTextSize(+e.target.value)}
                style={{ width: '80px', accentColor: 'var(--pink)', cursor: 'pointer' }} />
              <span style={{ fontSize: '10px', color: 'var(--t2)', width: '28px' }}>{textSize}px</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          display: 'flex', gap: '10px', justifyContent: 'flex-end',
          padding: '12px 20px', borderTop: '1px solid var(--bd)',
          flexShrink: 0,
        }}>
          <button onClick={() => { exitTextEditing(); onClose(); }} style={{
            padding: '9px 22px', background: 'var(--s2)', border: '1px solid var(--bd)',
            borderRadius: '10px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600',
            cursor: 'pointer',
          }}>{tx?.cancel || '取消'}</button>
          <button onClick={handleSave} disabled={saving} style={{
            padding: '9px 28px', background: saving ? 'rgba(255,0,144,0.4)' : 'var(--pink)',
            border: 'none', borderRadius: '10px', color: '#fff',
            fontSize: '13px', fontWeight: '700', cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.6 : 1,
          }}>
            {saving ? (tx?.saving || '儲存中...') : (tx?.apply || '套用')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ToolBtn({ icon, label, onClick, active }) {
  return (
    <button onClick={onClick} title={label} style={{
      padding: '6px 10px', background: active ? 'rgba(255,0,144,0.15)' : 'var(--s2)',
      border: `1px solid ${active ? 'var(--pink)' : 'var(--bd)'}`,
      borderRadius: '8px', color: active ? 'var(--pink)' : 'var(--t1)',
      fontSize: '14px', cursor: 'pointer', transition: 'all 0.15s',
      display: 'flex', alignItems: 'center', gap: '4px',
    }}>
      <span>{icon}</span>
      <span style={{ fontSize: '10px', fontWeight: '600' }}>{label}</span>
    </button>
  );
}
