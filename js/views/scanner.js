// Barcode scanner: live camera + on-device decoding, then an Open Food Facts lookup.
import { html, useState, useEffect, useRef } from '../lib.js';
import { lookupBarcode } from '../api.js';
import { nav, Icon } from '../ui.js';
import { FoodDetail, FoodEditor } from './food.js';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
let detectorPromise = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}
/** Native BarcodeDetector where the browser has one (Android), otherwise the bundled WASM decoder (iOS). */
export function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      if ('BarcodeDetector' in window) {
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          if (FORMATS.every(f => supported.includes(f))) return new window.BarcodeDetector({ formats: FORMATS });
        } catch { /* fall through */ }
      }
      await loadScript(new URL('vendor/barcode-ponyfill.js', document.baseURI).href);
      const api = window.BarcodeDetectionAPI;
      const wasm = new URL('vendor/zxing_reader.wasm', document.baseURI).href;
      api.prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasm : prefix + path) } });
      return new api.BarcodeDetector({ formats: FORMATS });
    })().catch(e => { detectorPromise = null; throw e; });
  }
  return detectorPromise;
}

export function Scanner({ ctx }) {
  const videoRef = useRef();
  const run = useRef({ stream: null, alive: true, paused: false });
  const [status, setStatus] = useState({ kind: 'starting' }); // starting | scanning | looking | notfound | error | denied
  const [torch, setTorch] = useState(null); // null = unsupported
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');

  const handleCode = async raw => {
    const digits = String(raw).replace(/\D/g, '');
    if (digits.length < 6) return;
    run.current.paused = true;
    navigator.vibrate?.(40);
    setStatus({ kind: 'looking', code: digits });
    try {
      const res = await lookupBarcode(digits);
      if (!run.current.alive) return;
      if (res.food) nav.replace(FoodDetail, { food: res.food, ctx }, 'page');
      else setStatus({ kind: 'notfound', code: digits, partial: res.partial });
    } catch {
      if (run.current.alive) setStatus({ kind: 'error', code: digits });
    }
  };
  const resume = () => { run.current.paused = false; setManual(false); setCode(''); setStatus({ kind: 'scanning' }); };

  useEffect(() => {
    const r = run.current;
    r.alive = true;
    let timer;
    (async () => {
      let detector;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('unsupported'), { name: 'NotSupportedError' });
        const [stream, det] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }),
          getDetector().catch(() => null),
        ]);
        if (!r.alive) { stream.getTracks().forEach(t => t.stop()); return; }
        r.stream = stream; detector = det;
        const v = videoRef.current;
        v.srcObject = stream;
        await v.play().catch(() => {});
        const track = stream.getVideoTracks()[0];
        if (track.getCapabilities?.().torch) setTorch(false);
        if (!detector) { setStatus({ kind: 'nodecoder' }); setManual(true); return; }
        setStatus({ kind: 'scanning' });
      } catch (e) {
        if (!r.alive) return;
        setStatus({ kind: 'denied', reason: e.name });
        setManual(true);
        return;
      }
      const canvas = document.createElement('canvas');
      const g = canvas.getContext('2d', { willReadFrequently: true });
      const tick = async () => {
        if (!r.alive) return;
        const v = videoRef.current;
        if (!r.paused && v && v.readyState >= 2 && v.videoWidth) {
          // Decode the central band of the frame, where the viewfinder is.
          const vw = v.videoWidth, vh = v.videoHeight;
          const sw = vw * 0.86, sh = Math.min(vh * 0.5, sw * 0.7);
          const scale = Math.min(1, 1100 / sw);
          canvas.width = Math.round(sw * scale); canvas.height = Math.round(sh * scale);
          g.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
          try {
            const found = await detector.detect(canvas);
            if (found.length && r.alive && !r.paused) handleCode(found[0].rawValue);
          } catch { /* keep scanning */ }
        }
        timer = setTimeout(tick, 140);
      };
      tick();
    })();
    return () => {
      r.alive = false;
      clearTimeout(timer);
      r.stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  const toggleTorch = async () => {
    const track = run.current.stream?.getVideoTracks()[0];
    try { await track.applyConstraints({ advanced: [{ torch: !torch }] }); setTorch(!torch); } catch { setTorch(null); }
  };
  const create = () => nav.replace(FoodEditor, { ctx, preset: { barcode: status.code, ...(status.partial || {}) } }, 'page');
  const submitManual = e => { e.preventDefault(); handleCode(code); };

  const k = status.kind;
  return html`<div class="page scanner" role="dialog" aria-label="Scan barcode">
    <video ref=${videoRef} playsinline muted autoplay></video>
    <div class="scan-shade"></div>
    <header class="scan-head">
      <button class="icon-btn glass" aria-label="Close" onClick=${() => nav.close()}><${Icon} name="x" /></button>
      <span class="scan-title">Scan barcode</span>
      ${torch !== null ? html`<button class=${'icon-btn glass' + (torch ? ' on' : '')} aria-label="Flashlight" aria-pressed=${torch} onClick=${toggleTorch}><${Icon} name="torch" /></button>` : html`<span style="width:44px"></span>`}
    </header>

    ${(k === 'scanning' || k === 'starting' || k === 'looking') && html`<div class="viewfinder">
      <i></i><i></i><i></i><i></i>
      ${k === 'scanning' && html`<span class="scan-line"></span>`}
    </div>`}

    <div class="scan-panel">
      ${k === 'starting' && html`<p><span class="spinner light"></span> Starting camera…</p>`}
      ${k === 'scanning' && !manual && html`<p>Point the camera at a barcode</p>`}
      ${k === 'looking' && html`<p><span class="spinner light"></span> Looking up ${status.code}…</p>`}
      ${k === 'denied' && html`<div class="scan-msg">
        <b>${status.reason === 'NotAllowedError' ? 'Camera access is off' : 'Camera unavailable'}</b>
        <span>${status.reason === 'NotAllowedError'
          ? 'Allow camera access for this site in Settings → Safari → Camera, then reopen the scanner. You can also type the barcode number.'
          : 'This device or browser can’t open the camera here. Type the barcode number instead.'}</span>
      </div>`}
      ${k === 'nodecoder' && html`<div class="scan-msg"><b>Scanner couldn’t load</b><span>Connect to the internet once so the scanner can finish installing, or type the barcode number.</span></div>`}
      ${k === 'notfound' && html`<div class="scan-msg">
        <b>${status.partial?.name ? `Found “${status.partial.name}”, but it has no nutrition data` : 'Not in the database yet'}</b>
        <span>Barcode ${status.code}. Add it once and the scanner will remember it on this phone.</span>
        <button class="btn btn-primary" onClick=${create}>Create this food</button>
        <button class="btn btn-glass" onClick=${resume}>Scan again</button>
      </div>`}
      ${k === 'error' && html`<div class="scan-msg">
        <b>Couldn’t look that up</b><span>Check your internet connection and try again.</span>
        <button class="btn btn-primary" onClick=${() => handleCode(status.code)}>Try again</button>
        <button class="btn btn-glass" onClick=${resume}>Scan a different one</button>
      </div>`}
      ${manual && k !== 'notfound' && k !== 'error' && k !== 'looking' && html`<form class="scan-manual" onSubmit=${submitManual}>
        <input class="input" inputmode="numeric" pattern="[0-9]*" placeholder="Barcode number" value=${code} onInput=${e => setCode(e.target.value)} aria-label="Barcode number" />
        <button class="btn btn-primary" type="submit" disabled=${code.replace(/\D/g, '').length < 6}>Look up</button>
      </form>`}
      ${!manual && (k === 'scanning' || k === 'starting') && html`<button class="btn btn-glass" onClick=${() => setManual(true)}><${Icon} name="keyboard" size=${18} /> Type the number instead</button>`}
    </div>
  </div>`;
}
