// Finds the four offered options in a screenshot. Everything runs in the
// browser: the image is never uploaded.
let reader;
async function getReader() {
  reader ??= import('./ocr/tesseract.esm.min.js').then(({ default: { createWorker, PSM } }) => {
    const file = (name) => new URL(`./ocr/${name}`, import.meta.url).href;
    return createWorker('eng', 1, {
      workerPath: file('worker.min.js'),
      corePath: file('tesseract-core-simd-lstm.wasm.js'),
      langPath: file('').replace(/\/$/, ''),
    }).then(async (worker) => {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      return worker;
    });
  });
  try {
    return await reader;
  } catch (error) {
    reader = null;
    throw error;
  }
}

// Dark text on white, enlarged, is easiest to read.
async function prepare(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1, 3000 / image.width));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.max(data[i], data[i + 1], data[i + 2]);
    sum += data[i];
  }
  const invert = sum / (data.length / 4) < 128;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = invert ? 255 - data[i] : data[i];
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

const NAMES = [
  [/will\s*power/i, 'willpower'],
  [/\b(order|chaos)\b/i, 'points'],
  [/ally.*(attack|atk)/i, 'Ally Attack Enhancement'],
  [/ally.*(damage|dmg)/i, 'Ally Damage Enhancement'],
  [/brand/i, 'Brand Power'],
  [/boss/i, 'Boss Damage'],
  [/additional/i, 'Additional Damage'],
  [/attack|atk/i, 'Attack Power'],
];
const AMOUNT = /[+\-–—−]\s*\d|\blv\.?\s*\d|\d\s*(increase|decrease|up|down)/i;

// Turns one piece of text into { kind, name, add }, or null.
// `add` is missing when plus or minus could not be read.
export function readOption(text) {
  const name = NAMES.find(([pattern]) => pattern.test(text))?.[1];
  if (/\bcost\b/i.test(text)) {
    if (/[-–—−]\s*100|decrease|reduc/i.test(text)) return { kind: 'cost', add: -1 };
    if (/\+\s*100|increase/i.test(text)) return { kind: 'cost', add: 1 };
    return null;
  }
  if (/re-?roll|refresh|other (item|option)/i.test(text)) {
    const amount = text.match(/[+]?\s*([12])\b/);
    return amount && { kind: 'reroll', add: +amount[1] };
  }
  if (/maintain|unchanged|no change|\bkeep/i.test(text)) return { kind: 'keep' };
  if (!name) return null;
  if (/change/i.test(text)) return { kind: 'change', name };
  const digit = text.match(/([+\-–—−])?\s*(?:lv\.?\s*)?([+\-–—−])?\s*([1-4])\b/i);
  if (!digit) return null;
  const sign = digit[1] ?? digit[2];
  const down = /decrease|reduc|down/i.test(text) || (sign && sign !== '+');
  const up = sign === '+' || /increase|\bup\b/i.test(text) || digit[3] > 1;
  const option = { kind: 'level', name };
  if (down) option.add = -digit[3];
  else if (up) option.add = +digit[3];
  return option;
}

// words: [{ text, bbox: { x0, y0, x1, y1 } }], grouped in lines
export function findOptions(lines) {
  // Text side by side on one line can belong to different options.
  const pieces = [];
  for (const words of lines) {
    let piece = null;
    for (const { text, bbox } of words) {
      const height = bbox.y1 - bbox.y0;
      if (piece && bbox.x0 - piece.x1 < height * 1.5) {
        piece.text += ` ${text}`;
        piece.x1 = bbox.x1;
        piece.y0 = Math.min(piece.y0, bbox.y0);
        piece.y1 = Math.max(piece.y1, bbox.y1);
      } else {
        piece = { text, ...bbox };
        pieces.push(piece);
      }
    }
  }
  pieces.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  // Join a name with the amount written just below it.
  const found = [];
  const used = new Set();
  pieces.forEach((piece, i) => {
    if (used.has(i)) return;
    let { text, y1 } = piece;
    let option = readOption(text);
    for (let j = i + 1; j < pieces.length && !option && !AMOUNT.test(text); j++) {
      const below = pieces[j];
      const overlap = Math.min(piece.x1, below.x1) - Math.max(piece.x0, below.x0);
      if (used.has(j) || overlap <= 0 || below.y0 - y1 > (piece.y1 - piece.y0) * 2 || below.y0 < y1 - 5) continue;
      text += ` ${below.text}`;
      y1 = below.y1;
      used.add(j);
      option = readOption(text);
    }
    if (option) found.push({ ...option, x: piece.x0, y: piece.y0, height: piece.y1 - piece.y0 });
  });
  // Read top to bottom, then left to right.
  return found.sort((a, b) => (Math.abs(a.y - b.y) > a.height ? a.y - b.y : a.x - b.x));
}

export async function readScreenshot(file) {
  const [worker, canvas] = await Promise.all([getReader(), prepare(file)]);
  const { data } = await worker.recognize(canvas, {}, { blocks: true });
  const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => l.words)));
  return findOptions(lines);
}
