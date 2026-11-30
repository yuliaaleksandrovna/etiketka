import { catalog } from './dataset.js';

export function loadImage(url) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

export function fingerprint(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 8, 8);
  ctx.drawImage(image, 0, 0, 8, 8);
  const pixels = ctx.getImageData(0, 0, 8, 8).data;
  return Array.from({ length: 64 }, (_, i) => {
    const rgb = pixels.slice(i * 4, i * 4 + 3);
    const mean = (rgb[0] + rgb[1] + rgb[2]) / 3;
    return [...rgb].map(value => (value - mean) / Math.max(90, mean)).concat(mean / 255);
  });
}

const distance = (left, right) => left.reduce((sum, pixel, i) =>
  sum + pixel.reduce((value, channel, j) => value + Math.abs(channel - right[i][j]) * (j === 3 ? .35 : 1), 0), 0) / left.length;

const edgeGridSize = 14;
const edgeSimilarityThreshold = .64;
const referenceAngles = [-15, -8, 0, 8, 15];
const referenceShifts = [-.08, 0, .08];
const referenceEdges = new Map();

function edgeVector(image, angle = 0, shift = 0) {
  const size = edgeGridSize;
  const inset = .12;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.rotate(angle * Math.PI / 180);
  ctx.translate(-size / 2, -size / 2);
  ctx.drawImage(image, (inset + shift) * image.width, inset * image.height,
    (1 - 2 * inset) * image.width, (1 - 2 * inset) * image.height, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const brightness = Array.from({ length: size * size }, (_, i) =>
    (pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]) / 3);
  const edges = [];
  // Skip outer cells to give the artwork more weight than the label frame.
  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      const i = y * size + x;
      edges.push(brightness[i + 1] - brightness[i - 1], brightness[i + size] - brightness[i - size]);
    }
  }
  const norm = Math.hypot(...edges);
  return norm ? edges.map(value => value / norm) : edges;
}

function artworkMatches(image, reference) {
  const { product, image: referenceImage } = reference;
  if (!referenceEdges.has(product.id)) {
    referenceEdges.set(product.id, referenceAngles.flatMap(angle =>
      referenceShifts.map(shift => edgeVector(referenceImage, angle, shift))));
  }
  const query = edgeVector(image);
  return referenceEdges.get(product.id).some(vector =>
    query.reduce((similarity, value, i) => similarity + value * vector[i], 0) >= edgeSimilarityThreshold);
}

let referenceIndex;
export async function imageSearch(image) {
  referenceIndex ??= Promise.all(catalog.map(async product => {
    const image = await loadImage(product.image);
    return { product, image, vector: fingerprint(image) };
  })).catch(error => {
    referenceIndex = undefined;
    throw error;
  });
  const query = fingerprint(image);
  const references = await referenceIndex;
  const ranked = references.map(({ product, vector }) => ({
    product, distance: distance(query, vector)
  })).sort((a, b) => a.distance - b.distance);
  const first = ranked[0];
  const margin = ranked[1].distance - first.distance;
  const hasVisiblePattern = query.some(pixel =>
    pixel.some((channel, index) => Math.abs(channel - query[0][index]) > .015)
  );
  const accepted = hasVisiblePattern && first.distance <= .29 && margin >= .035 &&
    artworkMatches(image, references.find(({ product }) => product === first.product));
  return { accepted, ranked };
}

export function textSearch(query) {
  const normalize = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  return catalog.filter(product => {
    const searchable = normalize([product.name, product.detail, product.terms].join(' '));
    return tokens.every(token => searchable.includes(token));
  });
}
