import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ArrowDownToLine, Check, ChevronDown, Crop, FlipHorizontal2, FlipVertical2, ImagePlus, RotateCcw, RotateCw, SlidersHorizontal, Sparkles, Upload, X, Images } from 'lucide-react';
import './image-tools.css';
import './image-tools-preview.css';
import './image-tools-crop.css';

type FitMode = 'contain' | 'cover';
type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif' | 'image/heic';
interface CompressionResult { format: OutputFormat; label: string; size: number; supported: boolean; reduction: number; }

interface Props { toast: (message: string) => void }
interface CropRect { x: number; y: number; width: number; height: number }
interface CropDrag { pointerId: number; mode: string; startX: number; startY: number; initial: CropRect }

const formatLabels: Record<OutputFormat, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP', 'image/avif': 'AVIF', 'image/heic': 'HEIC' };

function formatBytes(bytes: number) { if (bytes < 1024) return `${bytes} B`; if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`; return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 2 : 1)} MB`; }
function canvasBlob(canvas: HTMLCanvasElement, type: OutputFormat, quality: number) { return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality)); }

export function ImageTools({ toast }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const watermarkInput = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cropViewport = useRef<HTMLDivElement>(null);
  const cropDrag = useRef<CropDrag | null>(null);
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [watermarkImage, setWatermarkImage] = useState<HTMLImageElement | null>(null);
  const [watermarkUrl, setWatermarkUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [bright, setBright] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [blur, setBlur] = useState(0);
  const [sharpen, setSharpen] = useState(0);
  const [invert, setInvert] = useState(false);
  const [angle, setAngle] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [scale, setScale] = useState(100);
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 100, height: 100 });
  const [cropAspect, setCropAspect] = useState('free');
  const [cropEditing, setCropEditing] = useState(false);
  const [cropDrawMode, setCropDrawMode] = useState(false);
  const [fit, setFit] = useState<FitMode>('contain');
  const [quality, setQuality] = useState(85);
  const [format, setFormat] = useState<OutputFormat>('image/jpeg');
  const [watermark, setWatermark] = useState('');
  const [watermarkKind, setWatermarkKind] = useState<'text' | 'image'>('text');
  const [watermarkSize, setWatermarkSize] = useState(28);
  const [watermarkOpacity, setWatermarkOpacity] = useState(70);
  const [watermarkPosition, setWatermarkPosition] = useState('bottom-right');
  const [watermarkAngle, setWatermarkAngle] = useState(0);
  const [watermarkColor, setWatermarkColor] = useState('#ffffff');
  const [watermarkFont, setWatermarkFont] = useState('sans-serif');
  const [watermarkShadow, setWatermarkShadow] = useState(true);
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [backgroundOpacity, setBackgroundOpacity] = useState(100);
  const [transparentCorners, setTransparentCorners] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [originalSize, setOriginalSize] = useState(0);
  const [originalType, setOriginalType] = useState('');
  const [compressionResults, setCompressionResults] = useState<CompressionResult[]>([]);
  const [compressionBusy, setCompressionBusy] = useState(false);

  useEffect(() => () => { if (sourceUrl) URL.revokeObjectURL(sourceUrl); }, [sourceUrl]);
  useEffect(() => () => { if (watermarkUrl) URL.revokeObjectURL(watermarkUrl); }, [watermarkUrl]);

  const reset = () => { setBright(0); setContrast(0); setSaturation(0); setBlur(0); setSharpen(0); setInvert(false); setAngle(0); setFlipX(false); setFlipY(false); setScale(100); setCrop({ x: 0, y: 0, width: 100, height: 100 }); setCropAspect('free'); setCropEditing(false); setCropDrawMode(false); cropDrag.current = null; setFit('contain'); setQuality(85); setFormat('image/jpeg'); setWatermark(''); setWatermarkImage(null); setWatermarkUrl(''); setWatermarkKind('text'); setWatermarkSize(28); setWatermarkOpacity(70); setWatermarkPosition('bottom-right'); setWatermarkAngle(0); setWatermarkColor('#ffffff'); setWatermarkFont('sans-serif'); setWatermarkShadow(true); setBackgroundColor('#ffffff'); setBackgroundOpacity(100); setTransparentCorners(false); setShowOriginal(false); };
  function loadFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('请选择 PNG、JPEG、WebP 或其他图片文件'); return; }
    if (file.size > 20 * 1024 * 1024) { setError('请选择 20MB 以内的图片'); return; }
    setError(''); setBusy(true); const url = URL.createObjectURL(file); const image = new Image();
    image.onload = () => { setSource(image); setSourceUrl(url); setOriginalSize(file.size); setOriginalType(file.type); setFileName(file.name.replace(/\.[^.]+$/, '')); reset(); setCropEditing(true); setCompressionResults([]); setBusy(false); };
    image.onerror = () => { setError('图片读取失败，请重新选择'); setBusy(false); URL.revokeObjectURL(url); }; image.src = url;
  }
  function onFile(e: ChangeEvent<HTMLInputElement>) { loadFile(e.target.files?.[0]); e.target.value = ''; }
  function onWatermarkFile(e: ChangeEvent<HTMLInputElement>) { const file = e.target.files?.[0]; e.target.value = ''; if (!file || !file.type.startsWith('image/')) return; const url = URL.createObjectURL(file); const image = new Image(); image.onload = () => { setWatermarkImage(image); setWatermarkUrl(url); setWatermarkKind('image'); }; image.onerror = () => URL.revokeObjectURL(url); image.src = url; }
  const dimensions = useMemo(() => { if (!source) return null; const w = source.naturalWidth * scale / 100 * crop.width / 100; const h = source.naturalHeight * scale / 100 * crop.height / 100; const radians = angle * Math.PI / 180; return { width: Math.max(1, Math.round(w * Math.abs(Math.cos(radians)) + h * Math.abs(Math.sin(radians)))), height: Math.max(1, Math.round(w * Math.abs(Math.sin(radians)) + h * Math.abs(Math.cos(radians)))) }; }, [source, scale, crop, angle]);

  function startCropDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!cropEditing || event.button !== 0 || !cropViewport.current) return;
    const rect = cropViewport.current.getBoundingClientRect();
    const pointX = Math.min(100, Math.max(0, (event.clientX - rect.left) / rect.width * 100));
    const pointY = Math.min(100, Math.max(0, (event.clientY - rect.top) / rect.height * 100));
    const target = event.target as HTMLElement;
    const handle = target.closest<HTMLElement>('[data-crop-handle]')?.dataset.cropHandle;
    const inSelection = !!target.closest('.crop-selection');
    const mode = cropDrawMode ? 'draw' : handle ?? (inSelection ? 'move' : '');
    if (!mode) return;
    cropDrag.current = { pointerId: event.pointerId, mode, startX: pointX, startY: pointY, initial: { ...crop } };
    if (mode === 'draw') setCrop({ x: pointX, y: pointY, width: 1, height: 1 });
    cropViewport.current.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function updateCropDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = cropDrag.current;
    if (!drag || drag.pointerId !== event.pointerId || !cropViewport.current) return;
    const rect = cropViewport.current.getBoundingClientRect();
    const pointX = Math.min(100, Math.max(0, (event.clientX - rect.left) / rect.width * 100));
    const pointY = Math.min(100, Math.max(0, (event.clientY - rect.top) / rect.height * 100));
    const dx = pointX - drag.startX;
    const dy = pointY - drag.startY;
    const initial = drag.initial;
    const right = initial.x + initial.width;
    const bottom = initial.y + initial.height;
    if (drag.mode === 'draw') {
      const x = Math.min(99, Math.min(drag.startX, pointX));
      const y = Math.min(99, Math.min(drag.startY, pointY));
      setCrop({ x, y, width: Math.min(100 - x, Math.max(1, Math.abs(dx))), height: Math.min(100 - y, Math.max(1, Math.abs(dy))) });
      return;
    }
    if (drag.mode === 'move') {
      setCrop({ ...initial, x: Math.min(100 - initial.width, Math.max(0, initial.x + dx)), y: Math.min(100 - initial.height, Math.max(0, initial.y + dy)) });
      return;
    }
    let x = initial.x; let y = initial.y; let width = initial.width; let height = initial.height;
    if (drag.mode.includes('w')) { x = Math.min(right - 1, Math.max(0, initial.x + dx)); width = right - x; }
    if (drag.mode.includes('e')) width = Math.min(100 - initial.x, Math.max(1, initial.width + dx));
    if (drag.mode.includes('n')) { y = Math.min(bottom - 1, Math.max(0, initial.y + dy)); height = bottom - y; }
    if (drag.mode.includes('s')) height = Math.min(100 - initial.y, Math.max(1, initial.height + dy));
    setCrop({ x, y, width, height });
  }

  function endCropDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (cropDrag.current?.pointerId !== event.pointerId) return;
    const wasDrawing = cropDrag.current.mode === 'draw';
    cropDrag.current = null;
    if (wasDrawing) setCropDrawMode(false);
  }

  function setCropField(field: keyof CropRect, value: number) {
    setCrop(current => {
      if (field === 'x') return { ...current, x: Math.min(100 - current.width, Math.max(0, value)) };
      if (field === 'y') return { ...current, y: Math.min(100 - current.height, Math.max(0, value)) };
      if (field === 'width') return { ...current, width: Math.min(100 - current.x, Math.max(1, value)) };
      return { ...current, height: Math.min(100 - current.y, Math.max(1, value)) };
    });
  }

  const cropFilter = `brightness(${100 + bright}%) contrast(${100 + contrast}%) saturate(${100 + saturation}%)${invert ? ' invert(100%)' : ''}${blur ? ` blur(${blur}px)` : ''}`;

  useEffect(() => {
    const out = canvas.current; if (!out || !source) return;
    const radians = angle * Math.PI / 180; const sw = source.naturalWidth * crop.width / 100; const sh = source.naturalHeight * crop.height / 100; const w = Math.max(1, Math.round(sw * scale / 100)); const h = Math.max(1, Math.round(sh * scale / 100));
    out.width = Math.max(1, Math.ceil(w * Math.abs(Math.cos(radians)) + h * Math.abs(Math.sin(radians)))); out.height = Math.max(1, Math.ceil(w * Math.abs(Math.sin(radians)) + h * Math.abs(Math.cos(radians)))); const ctx = out.getContext('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, out.width, out.height); if ((!transparentCorners || format === 'image/jpeg') && backgroundOpacity > 0) { ctx.save(); ctx.globalAlpha = backgroundOpacity / 100; ctx.fillStyle = backgroundColor; ctx.fillRect(0, 0, out.width, out.height); ctx.restore(); } ctx.save(); ctx.translate(out.width / 2, out.height / 2); ctx.rotate(radians); ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1); ctx.filter = `brightness(${100 + bright}%) contrast(${100 + contrast}%) saturate(${100 + saturation}%)${invert ? ' invert(100%)' : ''}${blur ? ` blur(${blur}px)` : ''}`;
    const dx = -w / 2; const dy = -h / 2; const sx = source.naturalWidth * crop.x / 100; const sy = source.naturalHeight * crop.y / 100; ctx.drawImage(source, sx, sy, sw, sh, dx, dy, w, h); ctx.restore();
    if (sharpen > 0) {
      const image = ctx.getImageData(0, 0, out.width, out.height); const src = image.data; const copy = new Uint8ClampedArray(src); const strength = sharpen / 100;
      for (let y = 1; y < out.height - 1; y++) for (let x = 1; x < out.width - 1; x++) { const i = (y * out.width + x) * 4; for (let channel = 0; channel < 3; channel++) { const center = copy[i + channel] * (1 + 4 * strength); const neighbors = copy[i - 4 + channel] + copy[i + 4 + channel] + copy[i - out.width * 4 + channel] + copy[i + out.width * 4 + channel]; src[i + channel] = Math.max(0, Math.min(255, center - neighbors * strength)); } }
      ctx.putImageData(image, 0, 0);
    }
    if ((watermarkKind === 'text' && watermark.trim()) || (watermarkKind === 'image' && watermarkImage)) { ctx.save(); ctx.globalAlpha = watermarkOpacity / 100; const pad = 20 * scale / 100; if (watermarkKind === 'text') ctx.font = `600 ${watermarkSize * scale / 100}px ${watermarkFont}`; const lines = watermark.split(/\r?\n/); const contentWidth = watermarkKind === 'text' ? Math.max(...lines.map(line => ctx.measureText(line).width)) : Math.max(30, out.width * watermarkSize / 100); const lineHeight = watermarkSize * scale / 100 * 1.25; const contentHeight = watermarkKind === 'text' ? lineHeight * lines.length : contentWidth * (watermarkImage!.naturalHeight / watermarkImage!.naturalWidth); let x = pad; let y = pad; if (watermarkPosition.includes('right')) x = out.width - contentWidth - pad; if (watermarkPosition.includes('center')) x = (out.width - contentWidth) / 2; if (watermarkPosition.includes('bottom')) y = out.height - contentHeight - pad; if (watermarkPosition.includes('middle')) y = (out.height - contentHeight) / 2; ctx.translate(x + contentWidth / 2, y + contentHeight / 2); ctx.rotate(watermarkAngle * Math.PI / 180); if (watermarkKind === 'text') { ctx.fillStyle = watermarkColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = '#0008'; ctx.shadowBlur = watermarkShadow ? 4 : 0; lines.forEach((line, index) => ctx.fillText(line, 0, (index - (lines.length - 1) / 2) * lineHeight)); } else ctx.drawImage(watermarkImage!, -contentWidth / 2, -contentHeight / 2, contentWidth, contentHeight); ctx.restore(); }
  }, [source, angle, flipX, flipY, scale, crop, bright, contrast, saturation, blur, sharpen, invert, watermark, watermarkKind, watermarkImage, watermarkSize, watermarkOpacity, watermarkPosition, watermarkAngle, watermarkColor, watermarkFont, watermarkShadow, backgroundColor, backgroundOpacity, transparentCorners, format, showOriginal]);

  useEffect(() => {
    if (!source || !canvas.current || !originalSize) { setCompressionResults([]); setCompressionBusy(false); return; }
    let disposed = false; const timer = window.setTimeout(async () => {
      const current = canvas.current; if (!current) return;
      setCompressionBusy(true);
      const results = await Promise.all((Object.entries(formatLabels) as [OutputFormat, string][]).map(async ([mime, label]) => {
        const blob = await canvasBlob(current, mime, quality / 100); const supported = !!blob && blob.type === mime; const size = supported ? blob!.size : 0;
        return { format: mime, label, size, supported, reduction: supported ? (1 - size / originalSize) * 100 : 0 };
      }));
      if (!disposed) { setCompressionResults(results); setCompressionBusy(false); }
    }, 180);
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [source, originalSize, quality, format, angle, flipX, flipY, scale, crop, bright, contrast, saturation, blur, sharpen, invert, watermark, watermarkKind, watermarkImage, watermarkSize, watermarkOpacity, watermarkPosition, watermarkAngle, watermarkColor, watermarkFont, watermarkShadow, backgroundColor, backgroundOpacity, transparentCorners]);

  function download() { const out = canvas.current; if (!out || !source) return; out.toBlob(blob => { if (!blob) return; const actualFormat = (blob.type in formatLabels ? blob.type : 'image/png') as OutputFormat; const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${fileName || 'imagex-edit'}.${formatLabels[actualFormat].toLowerCase()}`; a.click(); URL.revokeObjectURL(url); toast('图片已导出'); }, format, quality / 100); }
  function rotate(delta: number) { setAngle(value => ((value + delta + 180) % 360 + 360) % 360 - 180); }
  function applyCropAspect(value: string) { setCropAspect(value); setCropEditing(true); setCropDrawMode(false); if (!source || value === 'free') return; const [aw, ah] = value.split(':').map(Number); const target = aw / ah; const imageAspect = source.naturalWidth / source.naturalHeight; const width = imageAspect > target ? target / imageAspect * 100 : 100; const height = imageAspect > target ? 100 : imageAspect / target * 100; setCrop({ x: (100 - width) / 2, y: (100 - height) / 2, width, height }); }
  const hasEdits = !!source && (bright !== 0 || contrast !== 0 || saturation !== 0 || blur !== 0 || sharpen !== 0 || invert || angle !== 0 || flipX || flipY || scale !== 100 || crop.x !== 0 || crop.y !== 0 || crop.width !== 100 || crop.height !== 100 || !!watermark || !!watermarkImage);
  const bestCompression = compressionResults.filter(item => item.supported).sort((a, b) => a.size - b.size)[0];
  const cropHandles = [{ id: 'nw', label: '左上' }, { id: 'n', label: '上边' }, { id: 'ne', label: '右上' }, { id: 'e', label: '右边' }, { id: 'se', label: '右下' }, { id: 's', label: '下边' }, { id: 'sw', label: '左下' }, { id: 'w', label: '左边' }];
  useEffect(() => { const selected = compressionResults.find(item => item.format === format); if (selected && !selected.supported) setFormat(bestCompression?.format ?? 'image/webp'); }, [compressionResults, format, bestCompression?.format]);
  return <section className="page-content image-tools-page">
    <div className="page-heading"><span className="eyebrow"><SlidersHorizontal size={13} /> IMAGE TOOLBOX</span><h1>图片工具<span> · 本地处理</span></h1><p>上传、预览、调整和导出图片。所有操作都在浏览器中完成，不包含 AI 处理或 AI 图片分析。</p></div>
    <div className="image-tools-capabilities"><span><SlidersHorizontal size={15} />图片编辑</span><span>格式转换 · 裁剪 · 调整 · 水印</span></div>
    <div className="image-tools-layout">
      <div className="image-preview-panel">
        {!source ? <button className="image-dropzone" onClick={() => input.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); }}><ImagePlus size={38} strokeWidth={1.2} /><strong>点击或拖拽文件到此处上传</strong><small>支持 PNG、JPEG、WebP 等常见格式 · 最大 20MB</small><span className="button primary small"><Upload size={15} />选择图片</span></button> : <><div className={`image-stage ${cropEditing ? 'crop-stage' : fit}`}>
          {cropEditing && <><div className="crop-image-wrap" ref={cropViewport} onPointerDown={startCropDrag} onPointerMove={updateCropDrag} onPointerUp={endCropDrag} onPointerCancel={endCropDrag}>
            <img src={source.src} alt="原图裁剪区域" draggable={false} style={{ filter: cropFilter }} />
            <div className="crop-overlay">
              <div className="crop-shade top" style={{ height: `${crop.y}%` }} />
              <div className="crop-shade left" style={{ top: `${crop.y}%`, width: `${crop.x}%`, height: `${crop.height}%` }} />
              <div className="crop-shade right" style={{ top: `${crop.y}%`, width: `${100 - crop.x - crop.width}%`, height: `${crop.height}%` }} />
              <div className="crop-shade bottom" style={{ top: `${crop.y + crop.height}%`, height: `${100 - crop.y - crop.height}%` }} />
              <div className={`crop-selection ${cropDrawMode ? 'drawing' : ''}`} role="group" aria-label="裁剪选区" style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%` }}>
                {cropAspect === 'free' && !cropDrawMode && cropHandles.map(handle => <button key={handle.id} type="button" className="crop-handle" data-crop-handle={handle.id} aria-label={`调整裁剪框${handle.label}`} />)}
              </div>
            </div>
          </div></>}
          {!cropEditing && showOriginal && <img src={source.src} alt="原始图片" />}
          <canvas ref={canvas} hidden={cropEditing || showOriginal} />
        </div><div className="image-preview-toolbar"><span>{dimensions ? `${dimensions.width} × ${dimensions.height}px` : ''}</span>{cropEditing && <span className="crop-toolbar-hint">{cropDrawMode ? '按住并拖动以重新框选' : '拖动选区或控制点调整；裁剪坐标基于原图'}</span>}<span className="spacer" />{cropEditing ? <button className="chip active" onClick={() => { setCropEditing(false); setCropDrawMode(false); }}><Check size={13} />查看处理效果</button> : <button className="chip" onClick={() => { setCropEditing(true); setShowOriginal(false); }}><Crop size={13} />编辑裁剪框</button>}{hasEdits && !cropEditing && <><button className={`chip ${showOriginal ? 'active' : ''}`} onClick={() => setShowOriginal(v => !v)}><Images size={13} />{showOriginal ? '查看处理后' : '对比原图'}</button><span className="edited-dot"><Check size={13} />已调整</span></>}<button className="icon-button" onClick={() => input.current?.click()} aria-label="更换图片"><ImagePlus size={16} /></button><button className="icon-button" onClick={() => { setSource(null); setSourceUrl(''); setFileName(''); reset(); }} aria-label="移除图片"><X size={16} /></button></div></>}
        <input ref={input} className="visually-hidden" type="file" accept="image/*" onChange={onFile} />
        {error && <p className="composer-error" role="alert">{error}</p>}
      </div>
      <aside className="image-controls">
        <div className="image-control-head"><div><span className="eyebrow">EDITING CONTROLS</span><h2>调整图片</h2></div><button className="text-button" onClick={reset} disabled={!source}><RotateCcw size={14} />重置</button></div>
        {!source ? <div className="tool-empty"><Sparkles size={22} /><p>上传图片后，这里会出现完整的编辑工具。</p></div> : <>
          <Control title="画面调整"><Range label="亮度" value={bright} min={-100} max={100} onChange={setBright} /><Range label="对比度" value={contrast} min={-100} max={100} onChange={setContrast} /><Range label="饱和度" value={saturation} min={-100} max={100} onChange={setSaturation} /><Range label="高斯模糊" value={blur} min={0} max={30} suffix="px" onChange={setBlur} /><Range label="锐化" value={sharpen} min={0} max={100} onChange={setSharpen} /><label className="switch-row"><span>反色</span><input type="checkbox" checked={invert} onChange={e => setInvert(e.target.checked)} /><i /></label></Control>
          <Control title="旋转与翻转"><div className="tool-button-row"><button className="chip" onClick={() => rotate(-90)}><RotateCcw size={15} />左转 90°</button><button className="chip" onClick={() => rotate(90)}><RotateCw size={15} />右转 90°</button><button className={`chip ${flipX ? 'active' : ''}`} onClick={() => setFlipX(v => !v)}><FlipHorizontal2 size={15} />水平</button><button className={`chip ${flipY ? 'active' : ''}`} onClick={() => setFlipY(v => !v)}><FlipVertical2 size={15} />垂直</button></div><Range label="角度" value={angle} min={-180} max={180} suffix="°" onChange={setAngle} /><label className="switch-row"><span>透明旋转边缘</span><input type="checkbox" checked={transparentCorners} onChange={e => setTransparentCorners(e.target.checked)} /><i /></label>{!transparentCorners && <div className="color-row"><span>背景颜色</span><input type="color" value={backgroundColor} onChange={e => setBackgroundColor(e.target.value)} /><Range label="透明度" value={backgroundOpacity} min={0} max={100} suffix="%" onChange={setBackgroundOpacity} /></div>}</Control>
          <Control title="裁剪与尺寸"><Range label="缩放" value={scale} min={25} max={200} suffix="%" onChange={setScale} /><label className="tool-select"><span>裁剪比例</span><select value={cropAspect} onChange={e => applyCropAspect(e.target.value)}><option value="free">自由裁剪</option><option value="1:1">1:1 方形</option><option value="3:2">3:2 横向</option><option value="2:3">2:3 竖向</option><option value="4:3">4:3 横向</option><option value="16:9">16:9 宽屏</option></select></label><div className="tool-button-row crop-actions"><button className={`chip ${cropEditing ? 'active' : ''}`} onClick={() => { setCropEditing(true); setCropDrawMode(false); }}><Crop size={14} />编辑裁剪框</button><button className={`chip ${cropDrawMode ? 'active' : ''}`} onClick={() => { setCropAspect('free'); setCropEditing(true); setCropDrawMode(true); }}><Crop size={14} />重新框选</button></div><div className="crop-grid"><CropNumberField label="X" value={crop.x} min={0} max={100 - crop.width} onFocus={() => { setCropEditing(true); setCropDrawMode(false); }} onValue={value => setCropField('x', value)} /><CropNumberField label="Y" value={crop.y} min={0} max={100 - crop.height} onFocus={() => { setCropEditing(true); setCropDrawMode(false); }} onValue={value => setCropField('y', value)} /><CropNumberField label="宽度" value={crop.width} min={1} max={100 - crop.x} onFocus={() => { setCropEditing(true); setCropDrawMode(false); }} onValue={value => setCropField('width', value)} /><CropNumberField label="高度" value={crop.height} min={1} max={100 - crop.y} onFocus={() => { setCropEditing(true); setCropDrawMode(false); }} onValue={value => setCropField('height', value)} /></div></Control>
          <Control title="水印"><div className="tool-button-row watermark-kind"><button className={`chip ${watermarkKind === 'text' ? 'active' : ''}`} onClick={() => setWatermarkKind('text')}>文字水印</button><button className={`chip ${watermarkKind === 'image' ? 'active' : ''}`} onClick={() => { setWatermarkKind('image'); if (!watermarkImage) watermarkInput.current?.click(); }}>图片水印</button></div><input ref={watermarkInput} className="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={onWatermarkFile} />{watermarkKind === 'text' ? <><input className="tool-text-input" value={watermark} onChange={e => setWatermark(e.target.value)} placeholder="输入水印文字（可换行）" /><div className="watermark-options"><label className="tool-select"><span>字体</span><select value={watermarkFont} onChange={e => setWatermarkFont(e.target.value)}><option value="sans-serif">无衬线</option><option value="serif">衬线</option><option value="monospace">等宽</option></select></label><label className="color-row"><span>颜色</span><input type="color" value={watermarkColor} onChange={e => setWatermarkColor(e.target.value)} /></label></div><label className="switch-row"><span>文字阴影</span><input type="checkbox" checked={watermarkShadow} onChange={e => setWatermarkShadow(e.target.checked)} /><i /></label></> : <div className="watermark-upload-row">{watermarkImage ? <><img src={watermarkImage.src} alt="水印预览" /><button className="text-button" onClick={() => watermarkInput.current?.click()}>更换图片</button><button className="icon-button" aria-label="移除水印" onClick={() => { setWatermarkImage(null); setWatermarkUrl(''); }}><X size={14} /></button></> : <button className="button secondary small" onClick={() => watermarkInput.current?.click()}><Upload size={14} />上传水印图片</button>}</div>}<div className="watermark-row"><Range label={watermarkKind === 'text' ? '字号' : '大小'} value={watermarkSize} min={10} max={watermarkKind === 'text' ? 96 : 60} suffix={watermarkKind === 'text' ? 'px' : '%'} onChange={setWatermarkSize} /><Range label="透明度" value={watermarkOpacity} min={10} max={100} suffix="%" onChange={setWatermarkOpacity} /></div><Range label="旋转" value={watermarkAngle} min={-180} max={180} suffix="°" onChange={setWatermarkAngle} /><label className="tool-select"><span>位置</span><select value={watermarkPosition} onChange={e => setWatermarkPosition(e.target.value)}><option value="top-left">左上</option><option value="top-center">顶部居中</option><option value="top-right">右上</option><option value="middle-center">正中</option><option value="bottom-left">左下</option><option value="bottom-center">底部居中</option><option value="bottom-right">右下</option></select></label></Control>
          <Control title="导出设置"><div className="export-grid"><label className="tool-select"><span>格式</span><select value={format} onChange={e => setFormat(e.target.value as OutputFormat)}>{Object.entries(formatLabels).map(([value, label]) => { const supported = compressionResults.find(item => item.format === value)?.supported; return <option key={value} value={value} disabled={compressionResults.length > 0 && supported === false}>{label}{compressionResults.length > 0 && supported === false ? '（不支持）' : ''}</option>; })}</select></label><Range label="质量" value={quality} min={10} max={100} suffix="%" onChange={setQuality} /></div><label className="tool-select"><span>预览方式</span><select value={fit} onChange={e => setFit(e.target.value as FitMode)}><option value="contain">完整显示</option><option value="cover">填充画布</option></select></label></Control>
          <button className="button primary full export-button" onClick={download}><ArrowDownToLine size={16} />导出 {formatLabels[format]} 图片</button>
        </>}
      </aside>
    </div>
    {source && <section className="compression-analysis" aria-live="polite">
      <div className="compression-analysis-head"><div><span className="eyebrow">COMPRESSION ANALYSIS</span><h2>各格式压缩大小</h2><p>根据当前编辑结果实际编码，显示每种格式的文件体积与压缩变化。</p></div>{compressionBusy && <span className="analysis-loading">正在分析各格式…</span>}</div>
      <div className="compression-summary"><div><span>原图文件</span><strong>{formatBytes(originalSize)}</strong><small>{originalType.replace('image/', '').toUpperCase() || '未知格式'} · {source.naturalWidth} × {source.naturalHeight}px</small></div><div><span>处理后尺寸</span><strong>{dimensions ? `${dimensions.width} × ${dimensions.height}` : '—'}</strong><small>当前裁剪、旋转和缩放结果</small></div><div><span>最小体积</span><strong>{bestCompression ? formatBytes(bestCompression.size) : '—'}</strong><small>{bestCompression ? `${bestCompression.label} · ${bestCompression.reduction >= 0 ? `减少 ${bestCompression.reduction.toFixed(1)}%` : `增加 ${Math.abs(bestCompression.reduction).toFixed(1)}%`}` : '等待浏览器编码'}</small></div></div>
      <div className="compression-table" role="table" aria-label="各图片格式压缩大小"><div className="compression-table-row compression-table-header" role="row"><span>格式</span><span>导出大小</span><span>相对原图</span><span>压缩变化</span><span>操作</span></div>{compressionResults.map(item => <button key={item.format} type="button" className={`compression-table-row ${format === item.format ? 'selected' : ''} ${!item.supported ? 'unsupported' : ''}`} disabled={!item.supported} onClick={() => setFormat(item.format)} role="row"><strong>{item.label}</strong><span>{item.supported ? formatBytes(item.size) : '浏览器不支持'}</span><span>{item.supported && originalSize ? `${(item.size / originalSize * 100).toFixed(1)}%` : '—'}</span><span>{item.supported && originalSize ? item.reduction >= 0 ? `减少 ${item.reduction.toFixed(1)}%` : `增加 ${Math.abs(item.reduction).toFixed(1)}%` : '—'}</span><span>{item.supported ? format === item.format ? '当前格式' : '使用此格式' : '不可用'}</span></button>)}</div>
      <p className="compression-analysis-note">分析基于当前浏览器的 Canvas 编码器；JPEG、WebP 会受质量滑块影响，PNG 通常为无损编码。AVIF、HEIC 会先检测当前浏览器是否支持原生编码，不支持时不会把回退格式冒充为目标格式。</p>
    </section>}
  </section>;
}

function Control({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return <section className={`image-control ${open ? 'open' : 'closed'}`}><button type="button" className="image-control-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}><h3>{title}</h3><ChevronDown size={16} aria-hidden="true" /></button>{open && <div className="image-control-content">{children}</div>}</section>;
}
function CropNumberField({ label, value, min, max, onFocus, onValue }: { label: string; value: number; min: number; max: number; onFocus: () => void; onValue: (value: number) => void }) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(1))));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(String(Number(value.toFixed(1)))); }, [value, focused]);
  function commit() {
    const parsed = draft.trim() === '' || draft === '.' ? value : Number(draft);
    const rounded = Math.round((Number.isFinite(parsed) ? parsed : value) * 10) / 10;
    const next = Math.min(max, Math.max(min, rounded));
    onValue(next);
    setDraft(String(Number(next.toFixed(1))));
    setFocused(false);
  }
  return <label className="crop-number-field">{label}<input type="text" inputMode="decimal" value={draft} onFocus={() => { setFocused(true); onFocus(); }} onChange={event => { const next = event.target.value; if (!/^\d*\.?\d*$/.test(next)) return; setDraft(next); if (next !== '' && next !== '.') { const parsed = Number(next); if (parsed >= min && parsed <= max) onValue(parsed); } }} onBlur={commit} aria-label={`裁剪${label}`} /></label>;
}
function Range({ label, value, min, max, suffix = '', onChange }: { label: string; value: number; min: number; max: number; suffix?: string; onChange: (value: number) => void }) { return <label className="range-row"><span>{label}</span><input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} /><output>{value}{suffix}</output></label>; }
