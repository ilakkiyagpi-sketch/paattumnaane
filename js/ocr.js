// Read text from a photo of a book page, on the phone itself (Tesseract OCR, Tamil + English).
// The OCR engine (~4 MB) and the Tamil/English language data (~10 MB) are downloaded the first
// time this is used, then kept by the browser (service worker + IndexedDB) for offline use.
// The photo itself never leaves the phone.

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let libPromise = null;
let workerPromise = null;
let progressFn = null;

function loadLib() {
  if (window.Tesseract) return Promise.resolve();
  return (libPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TESSERACT;
    s.onload = resolve;
    s.onerror = () => { libPromise = null; reject(new Error('Could not download the text reader. Connect to the internet once (only the first time) and try again.')); };
    document.head.append(s);
  }));
}

async function getWorker() {
  await loadLib();
  return (workerPromise ||= (async () => {
    const w = await window.Tesseract.createWorker(['tam', 'eng'], 1, {
      logger: m => progressFn && progressFn(m)
    });
    // 6 = one uniform block of text: best for notation laid out in rows
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    return w;
  })().catch(e => { workerPromise = null; throw e; }));
}

// Grey-scale, enlarge and boost contrast: OCR reads printed Tamil much better this way.
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const target = 2200;
  const k = Math.min(3, target / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), hgt = Math.round(bmp.height * k);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hgt;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, hgt);
  const img = g.getImageData(0, 0, w, hgt), d = img.data;
  // simple auto-levels on luminance
  let lo = 255, hi = 0;
  const lum = new Uint8ClampedArray(w * hgt);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; lum[j] = y; }
  const hist = new Uint32Array(256); lum.forEach(v => hist[v]++);
  let acc = 0; const n = lum.length;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.02) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = Math.max(0, Math.min(255, (lum[j] - lo) * 255 / span)); d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(img, 0, 0);
  return cv;
}

/** Returns the recognised text. onProgress gets {label, value 0..1}. */
export async function readImage(file, onProgress) {
  progressFn = m => {
    if (!onProgress) return;
    const label = m.status === 'recognizing text' ? 'Reading the page…'
      : /load|download/i.test(m.status) ? 'Downloading text reader (first time only)…'
      : 'Getting ready…';
    onProgress({ label, value: typeof m.progress === 'number' ? m.progress : 0 });
  };
  onProgress && onProgress({ label: 'Getting ready…', value: 0 });
  const [worker, canvas] = await Promise.all([getWorker(), prepare(file)]);
  const { data } = await worker.recognize(canvas);
  return data.text || '';
}
