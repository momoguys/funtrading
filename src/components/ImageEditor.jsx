import { useState, useEffect, useRef, useCallback } from 'react';
import * as fabric from 'fabric';

/* ── Fabric.js Image Editor Modal (v7) ── */
export default function ImageEditor({ open, imageFile, onSave, onClose, tx }) {
  const canvasRef = useRef(null);
  const fabricCanvas = useRef(null);
  const fabricImage = useRef(null);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [saving, setSaving] = useState(false);
  const [drawingMode, setDrawingMode] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [brushColor, setBrushColor] = useState('#ff0000');
  const [brushWidth, setBrushWidth] = useState(3);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textSize, setTextSize] = useState(24);
  const [textInput, setTextInput] = useState('');
  const MAX_TEXT_LENGTH = 15;

  // ── Helper functions (must be defined BEFORE useEffect) ──
  const fitImageToCanvas = (fc, img) => {
    const cw = fc.getWidth();
    const ch = fc.getHeight();
    const scale = Math.min(cw / img.width, ch / img.height) * 0.92;
    img.set({
      scaleX: scale,
      scaleY: scale,
      originX: 'center',
      originY: 'center',
    });
    // Use canvas.centerObject() for reliable centering in v7
    fc.centerObject(img);
  };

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

  // Init / destroy canvas
  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const container = canvasRef.current.parentElement;
    // Ensure minimum dimensions to avoid black screen
    const w = (container && container.clientWidth > 100) ? Math.min(container.clientWidth - 32, 800) : 700;
    const h = (window.innerHeight > 360) ? Math.min(window.innerHeight - 260, 520) : 400;

    const fc = new fabric.Canvas(canvasRef.current, {
      width: w,
      height: h,
      backgroundColor: '#1a1a1a',
      preserveObjectStacking: true,
      isDrawingMode: false,
    });
    fabricCanvas.current = fc;

    // Configure brush (must create PencilBrush manually in v7)
    fc.freeDrawingBrush = new fabric.PencilBrush(fc);
    fc.freeDrawingBrush.color = brushColor;
    fc.freeDrawingBrush.width = brushWidth;

    // Load image
    if (imageFile) {
      const url = URL.createObjectURL(imageFile);
      fabric.Image.fromURL(url).then((img) => {
        fabricImage.current = img;
        fitImageToCanvas(fc, img);
        fc.add(img);
        // Set clipPath to image bounds so drawings don't overflow
        updateClipPath();
        fc.requestRenderAll();
        URL.revokeObjectURL(url);
      }).catch(err => {
        console.error('Failed to load image:', err);
        URL.revokeObjectURL(url);
      });
    }

    // Problem #3: Disable multi-select
    const preventMultiSelect = () => {
      const active = fc.getActiveObjects();
      if (active.length > 1) {
        fc.discardActiveObject();
        if (active[0]) fc.setActiveObject(active[0]);
      }
    };
    fc.on('selection:created', preventMultiSelect);
    fc.on('selection:updated', preventMultiSelect);

    return () => {
      fc.off('selection:created', preventMultiSelect);
      fc.off('selection:updated', preventMultiSelect);
      fc.dispose();
      fabricCanvas.current = null;
      fabricImage.current = null; // Clean up image ref to prevent memory leak
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, imageFile]);

  // Apply transforms
  useEffect(() => {
    const fc = fabricCanvas.current;
    const img = fabricImage.current;
    if (!fc || !img) return;
    img.set({ flipX: flipH, flipY: flipV, angle: rotation });
    // Re-center image after rotation
    fitImageToCanvas(fc, img);
    // Update clipPath to match transformed image
    updateClipPath();
    fc.requestRenderAll();
  }, [flipH, flipV, rotation, updateClipPath]);

  // Apply filters (temporarily disabled due to import issues)
  // useEffect(() => {
  //   const fc = fabricCanvas.current;
  //   const img = fabricImage.current;
  //   if (!fc || !img) return;
  //   img.filters = [];
  //   if (brightness !== 0) {
  //     img.filters.push(new filters.Brightness({ brightness: brightness / 100 }));
  //   }
  //   if (contrast !== 0) {
  //     img.filters.push(new filters.Contrast({ contrast: contrast / 100 }));
  //   }
  //   img.applyFilters();
  //   fc.requestRenderAll();
  // }, [brightness, contrast]);

  // Update brush settings
  useEffect(() => {
    const fc = fabricCanvas.current;
    if (!fc || !fc.freeDrawingBrush) return;
    if (fc.isDrawingMode) {
      fc.freeDrawingBrush.color = brushColor;
      fc.freeDrawingBrush.width = brushWidth;
    }
  }, [brushColor, brushWidth]);

  // Toggle drawing mode
  useEffect(() => {
    const fc = fabricCanvas.current;
    if (!fc) return;
    fc.isDrawingMode = drawingMode;
    if (drawingMode) {
      setTextMode(false);
      fc.selection = false;
    } else {
      fc.selection = true;
    }
  }, [drawingMode]);

  // Toggle text mode
  useEffect(() => {
    const fc = fabricCanvas.current;
    const img = fabricImage.current;
    const canvasEl = canvasRef.current;
    if (!fc || !canvasEl) return;
    if (textMode) {
      setDrawingMode(false);
      fc.isDrawingMode = false;
      // Make image non-interactive so clicks pass through
      if (img) {
        img.set({ selectable: false, evented: false });
        fc.discardActiveObject();
        fc.requestRenderAll();
      }
      // Use native DOM click so we bypass Fabric.js event filtering
      const handleCanvasClick = (e) => {
        if (!textInput.trim()) return; // Require text input
        const rect = canvasEl.getBoundingClientRect();
        const scaleX = fc.getWidth() / rect.width;
        const scaleY = fc.getHeight() / rect.height;
        const pointer = {
          x: (e.clientX - rect.left) * scaleX,
          y: (e.clientY - rect.top) * scaleY,
        };
        const text = new fabric.IText(textInput, {
          left: pointer.x,
          top: pointer.y,
          fill: textColor,
          fontSize: textSize,
          fontFamily: 'Arial',
          fontWeight: 'bold',
          selectable: true,
          editable: true,
          evented: true,
        });
        fc.add(text);
        fc.setActiveObject(text);
        fc.requestRenderAll();
        setTextInput(''); // Clear input after adding text
        setTextMode(false);
      };
      canvasEl.addEventListener('click', handleCanvasClick);
      return () => {
        canvasEl.removeEventListener('click', handleCanvasClick);
        // Restore image interactivity when leaving text mode
        if (img) {
          img.set({ selectable: true, evented: true });
          fc.requestRenderAll();
        }
      };
    } else {
      // Restore image when textMode turns off manually
      if (img) {
        img.set({ selectable: true, evented: true });
        fc.requestRenderAll();
      }
    }
  }, [textMode, textInput, textColor, textSize]);

  const handleRotate = (deg) => {
    setRotation((r) => (r + deg) % 360);
  };

  const handleFlipH = () => setFlipH((h) => !h);
  const handleFlipV = () => setFlipV((v) => !v);

  const handleReset = () => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(0);
    setContrast(0);
    setDrawingMode(false);
    setTextMode(false);
    const img = fabricImage.current;
    const fc = fabricCanvas.current;
    if (img && fc) {
      img.filters = [];
      img.applyFilters();
      fitImageToCanvas(fc, img);
      img.set({ flipX: false, flipY: false, angle: 0 });
      // Remove all objects except image
      const objectsToRemove = fc.getObjects().filter(obj => obj !== img);
      objectsToRemove.forEach(obj => fc.remove(obj));
      // Reset clipPath
      fc.clipPath = null;
      updateClipPath();
      fc.requestRenderAll();
    }
  };

  const handleSave = useCallback(async () => {
    const fc = fabricCanvas.current;
    if (!fc || !imageFile) return;
    setSaving(true);
    try {
      // Disable drawing mode before save
      fc.isDrawingMode = false;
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
  }, [imageFile, onSave]);

  if (!open) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '16px',
      cursor: 'pointer'
    }} onClick={onClose}>
      <div style={{
        background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '18px',
        width: '100%', maxWidth: '860px', maxHeight: '92vh',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 24px 80px rgba(0,0,0,0.7)',
      }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 20px', borderBottom: '1px solid var(--bd)',
          flexShrink: 0,
        }}>
          <div style={{ fontSize: '15px', fontWeight: '700' }}>
            {tx?.editImage || '編輯圖片'}
          </div>
          <button onClick={onClose} style={{
            width: '32px', height: '32px', borderRadius: '50%',
            background: 'var(--s2)', border: '1px solid var(--bd)',
            color: 'var(--t1)', fontSize: '16px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>×</button>
        </div>

        {/* Canvas Area - scrollable on small screens */}
        <div style={{
          flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '16px', overflow: 'auto', minHeight: '180px',
        }}>
          <canvas ref={canvasRef} />
        </div>

        {/* Toolbar - scrollable on small screens */}
        <div style={{
          padding: '12px 20px', borderTop: '1px solid var(--bd)',
          display: 'flex', flexDirection: 'column', gap: '10px',
          overflowY: 'auto', flexShrink: 0, maxHeight: '40vh',
        }}>
          {/* Row 1: Transform buttons */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <ToolBtn icon="↺" label={tx?.rotateLeft || '左轉'} onClick={() => handleRotate(-90)} />
            <ToolBtn icon="↻" label={tx?.rotateRight || '右轉'} onClick={() => handleRotate(90)} />
            <ToolBtn icon="⇔" label={tx?.flipH || '水平翻轉'} onClick={handleFlipH} active={flipH} />
            <ToolBtn icon="⇕" label={tx?.flipV || '垂直翻轉'} onClick={handleFlipV} active={flipV} />
            <ToolBtn icon="✎" label={tx?.draw || '塗鴉'} onClick={() => setDrawingMode(!drawingMode)} active={drawingMode} />
            <ToolBtn icon="T" label={tx?.text || '文字'} onClick={() => setTextMode(!textMode)} active={textMode} />
            <ToolBtn icon="↺" label={tx?.reset || '重置'} onClick={handleReset} />

            <div style={{ flex: 1 }} />
          </div>

          {/* Row 2: Drawing tools (shown when drawing mode is active) */}
          {drawingMode && (
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.brushColor || '畫筆顏色'}:</label>
              <input
                type="color"
                value={brushColor}
                onChange={(e) => setBrushColor(e.target.value)}
                style={{ width: '30px', height: '24px', border: 'none', background: 'none', cursor: 'pointer' }}
              />
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.brushSize || '畫筆大小'}:</label>
              <input
                type="range"
                min="1"
                max="20"
                value={brushWidth}
                onChange={(e) => setBrushWidth(+e.target.value)}
                style={{ width: '80px', accentColor: 'var(--pink)', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '10px', color: 'var(--t2)', width: '20px' }}>{brushWidth}</span>
            </div>
          )}

          {/* Row 3: Text tools (shown when text mode is active) */}
          {textMode && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value.slice(0, MAX_TEXT_LENGTH))}
                placeholder={tx?.enterText || '輸入文字...'}
                maxLength={MAX_TEXT_LENGTH}
                style={{
                  flex: '1', minWidth: '120px', padding: '8px 12px',
                  background: 'var(--s2)', border: '1px solid var(--bd)',
                  borderRadius: '8px', fontSize: '13px', color: 'var(--t1)',
                  outline: 'none', fontFamily: 'inherit',
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.target.blur(); } }}
              />
              <span style={{ fontSize: '10px', color: 'var(--t3)' }}>
                {textInput.length}/{MAX_TEXT_LENGTH}
              </span>
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.textColor || '顏色'}:</label>
              <input
                type="color"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                style={{ width: '30px', height: '24px', border: 'none', background: 'none', cursor: 'pointer' }}
              />
              <label style={{ fontSize: '11px', color: 'var(--t3)' }}>{tx?.textSize || '大小'}:</label>
              <input
                type="range"
                min="12"
                max="72"
                value={textSize}
                onChange={(e) => setTextSize(+e.target.value)}
                style={{ width: '60px', accentColor: 'var(--pink)', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '10px', color: 'var(--t2)' }}>{textSize}px</span>
            </div>
          )}

          {/* Row 4: Filters (always shown) */}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <FilterSlider label={tx?.brightness || '亮度'} value={brightness} onChange={setBrightness} min={-100} max={100} />
            <FilterSlider label={tx?.contrast || '對比度'} value={contrast} onChange={setContrast} min={-100} max={100} />
          </div>
        </div>

        {/* Footer - always visible */}
        <div style={{
          display: 'flex', gap: '10px', justifyContent: 'flex-end',
          padding: '12px 20px', borderTop: '1px solid var(--bd)',
          flexShrink: 0,
        }}>
          <button onClick={onClose} style={{
            padding: '9px 22px', background: 'var(--s2)', border: '1px solid var(--bd)',
            borderRadius: '10px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600',
            cursor: 'pointer',
          }}>{tx?.cancel || '取消'}</button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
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

/* ── Toolbar Button ── */
function ToolBtn({ icon, label, onClick, active }) {
  return (
    <button
      onClick={onClick}
      title={label}
      style={{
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

/* ── Filter Slider ── */
function FilterSlider({ label, value, onChange, min, max }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <span style={{ fontSize: '11px', color: 'var(--t3)', whiteSpace: 'nowrap' }}>{label}</span>
      <input
        type="range" min={min} max={max} value={value}
        onChange={(e) => onChange(+e.target.value)}
        style={{ width: '80px', accentColor: 'var(--pink)', cursor: 'pointer' }}
      />
      <span style={{ fontSize: '10px', color: 'var(--t2)', width: '28px', textAlign: 'right' }}>{value}</span>
    </div>
  );
}

const iconBtnStyle = {
  width: '28px', height: '28px', borderRadius: '6px',
  background: 'var(--s2)', border: '1px solid var(--bd)',
  color: 'var(--t1)', fontSize: '14px', cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};
