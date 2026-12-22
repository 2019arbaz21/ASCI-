const RAMP = ' .:-=+*#%@';   // dark -> bright
const INK = '#f8dccd';       // skin-tone color when video colors are off
const BG = '#05031a';
const INTRO = 5;             // seconds for the draw-in effect
const CELL_W = 6, CELL_H = 10;

const $ = id => document.getElementById(id);
const screen = $('screen'), ctx = screen.getContext('2d');
const video = document.createElement('video');
video.loop = true;
video.playsInline = true;

const small = document.createElement('canvas');
const sctx = small.getContext('2d', { willReadFrequently: true });

let source = video;      // the video or picture being shown
let box = null;          // picture area without black borders
let appear = [];         // random moment at which each cell shows up
let introStart = 0;

const brightness = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

// Look at the current frame and grow the box around everything that isn't black
function updateBox() {
  const sw = source.videoWidth || source.naturalWidth;
  const sh = source.videoHeight || source.naturalHeight;
  const w = 160, h = Math.max(1, Math.round(160 * sh / sw));
  small.width = w; small.height = h;
  sctx.clearRect(0, 0, w, h);
  sctx.drawImage(source, 0, 0, w, h);
  const d = sctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (brightness(d, (y * w + x) * 4) > 24) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
      }
    }
  }
  if (x1 <= x0 || y1 <= y0) return;
  const s = sw / w;
  const found = { x0: x0 * s, y0: y0 * s, x1: x1 * s, y1: y1 * s };
  box = !box ? found : {
    x0: Math.min(box.x0, found.x0), y0: Math.min(box.y0, found.y0),
    x1: Math.max(box.x1, found.x1), y1: Math.max(box.y1, found.y1)
  };
}

function drawFrame(now) {
  requestAnimationFrame(drawFrame);
  const isVideo = source === video;
  if (isVideo ? video.readyState < 2 : !source.complete) return;
  if (!box || (isVideo && video.currentTime < 3)) updateBox();
  if (!box) return;

  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  const cols = Number($('cols').value);
  const rows = Math.max(1, Math.round(cols * (bh / bw) * (CELL_W / CELL_H)));
  small.width = cols; small.height = rows;
  sctx.drawImage(source, box.x0, box.y0, bw, bh, 0, 0, cols, rows);
  const d = sctx.getImageData(0, 0, cols, rows).data;

  // Stretch contrast, ignoring the darkest and brightest 2%
  const sorted = [];
  for (let i = 0; i < d.length; i += 4) sorted.push(brightness(d, i));
  sorted.sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.02)];
  const hi = sorted[Math.floor(sorted.length * 0.98)];
  if (hi < 20) return; // black flash: keep the last picture

  if (screen.width !== cols * CELL_W || screen.height !== rows * CELL_H) {
    screen.width = cols * CELL_W;
    screen.height = rows * CELL_H;
    appear = Array.from({ length: cols * rows }, Math.random);
  }
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, screen.width, screen.height);
  ctx.font = 'bold 10px monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = INK;

  const reveal = (now - introStart) / (INTRO * 1000);
  const useColor = $('color').checked;
  for (let n = 0; n < cols * rows; n++) {
    if (appear[n] > reveal) continue;
    const i = n * 4;
    const level = Math.min(1, Math.max(0, (brightness(d, i) - lo) / (hi - lo || 1)));
    const char = RAMP[Math.round(level * (RAMP.length - 1))];
    if (char === ' ') continue;
    if (useColor) ctx.fillStyle = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`;
    ctx.fillText(char, (n % cols) * CELL_W, Math.floor(n / cols) * CELL_H);
  }
}

function start(next) {
  source = next;
  box = null;
  introStart = performance.now();
  $('message').textContent = '';
  $('toggle').hidden = next !== video;
  $('toggle').textContent = 'Pause';
}

const fail = () => $('message').textContent = 'This file could not be opened. Try a JPG, PNG or MP4.';
let url = '';

$('file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  video.pause();
  URL.revokeObjectURL(url);
  url = URL.createObjectURL(file);

  if (file.type.startsWith('image/')) {
    const img = new Image();
    img.onload = () => start(img);
    img.onerror = fail;
    img.src = url;
  } else {
    video.src = url;
    video.play().then(() => start(video)).catch(fail);
  }
  e.target.value = ''; // allows picking the same file again
});

$('toggle').onclick = () => {
  if (video.paused) video.play(); else video.pause();
  $('toggle').textContent = video.paused ? 'Play' : 'Pause';
};
$('replay').onclick = () => introStart = performance.now();

requestAnimationFrame(drawFrame);
