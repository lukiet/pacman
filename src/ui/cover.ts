import type { PhotoResult } from '../shared/types';
import { svgDataUrl } from './art';
import { ANIMAL_INFO, photoPose, RATING_LABEL } from './text';

const W = 600;
const H = 800;
const DISPLAY = 'Georgia, "Times New Roman", serif';
const BODY = '"Trebuchet MS", system-ui, sans-serif';

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** Draws the best shot of a round as a magazine cover. */
export async function drawCover(photo: PhotoResult, roundScore: number): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const animal = await load(svgDataUrl(photo.animal, photoPose(photo)));

  const sky = g.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, '#86B6C9');
  sky.addColorStop(0.65, '#FFF4DC');
  sky.addColorStop(1, '#E8763A');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#D9A441';
  g.beginPath();
  g.arc(445, 290, 90, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7A8B3C';
  g.beginPath();
  g.moveTo(0, 540);
  g.quadraticCurveTo(W / 2, 480, W, 550);
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.fill();

  if (animal) {
    // Closer shots fill more of the frame.
    const width = Math.max(320, 540 - photo.distance * 45);
    const height = width * (animal.height / animal.width || 1);
    g.drawImage(animal, (W - width) / 2, 620 - height, width, height);
  }

  const text = (value: string, x: number, y: number, size: number, font: string, fill: string): void => {
    g.font = `bold ${size}px ${font}`;
    g.lineWidth = Math.max(4, size / 9);
    g.lineJoin = 'round';
    g.strokeStyle = '#2B1A0E';
    g.strokeText(value, x, y, W - 60);
    g.fillStyle = fill;
    g.fillText(value, x, y, W - 60);
  };
  g.textAlign = 'center';
  text('SAFARI', W / 2, 135, 128, DISPLAY, '#FFF4DC');
  text('SNAP THE BIG FIVE', W / 2, 180, 28, BODY, '#E8763A');
  const info = ANIMAL_INFO[photo.animal];
  g.textAlign = 'left';
  text(`${info.swahili.toUpperCase()}!`, 34, 670, 70, DISPLAY, '#D9A441');
  text(`The ${info.name.toLowerCase()} up close`, 36, 712, 30, BODY, '#FFF4DC');
  text(`${RATING_LABEL[photo.rating]}  ·  ${photo.score} pts`, 36, 756, 30, BODY, '#FFF4DC');
  g.textAlign = 'right';
  text(`Score ${roundScore}`, W - 34, 225, 26, BODY, '#FFF4DC');

  g.strokeStyle = '#2B1A0E';
  g.lineWidth = 16;
  g.strokeRect(8, 8, W - 16, H - 16);
  return canvas;
}

export const toPng = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, 'image/png');
    } catch {
      resolve(null);
    }
  });
