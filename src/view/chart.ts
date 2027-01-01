import { type Place, PORTS, type PortId } from '../content/ports.ts';
import { findLeg, trackOf } from '../sim/route.ts';
import { LAND } from './land.ts';
import { type Frame, frameFor, project, type Room } from './projection.ts';

const PAPER = [227, 207, 162] as const;
const LAND_TONE = [189, 122, 64] as const;
const COAST = [74, 38, 26] as const;
const SHOAL = [196, 168, 120] as const;

/** A little ship, drawn a pixel at a time. */
const SHIP = ['...a....', '..aba...', '.abba.a.', 'abbbaaba', '...a..a.', 'cccccccc', '.cccccc.'];
const INK: Readonly<Record<string, string>> = { a: '#4a261a', b: '#f6ead0', c: '#7d1f2b' };

export interface ChartScene {
  readonly ship: Place;
  /** The leg being sailed, or being thought about in port. */
  readonly leg?: { readonly from: PortId; readonly to: PortId; readonly sailing: boolean };
  readonly visited: readonly PortId[];
  readonly close: boolean;
}

/** Screen pixels hidden behind panels. */
export type Covered = Pick<Room, 'left' | 'bottom' | 'top'>;

export interface Chart {
  readonly draw: (scene: ChartScene, panels: Covered) => void;
}

/** Big pixels across the shorter side of the screen. */
const ROWS = 420;

export const createChart = (canvas: HTMLCanvasElement, labels: HTMLElement): Chart => {
  const pen = canvas.getContext('2d') as CanvasRenderingContext2D;
  const paper = document.createElement('canvas');
  const paperPen = paper.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const names = new Map(
    (Object.keys(PORTS) as PortId[]).map((id) => {
      const label = document.createElement('span');
      label.textContent = PORTS[id].name.split(',')[0] ?? '';
      labels.append(label);
      return [id, label] as const;
    }),
  );
  let drawn = '';

  /** Fills the land, then turns every pixel into plain land, coast, shallows or paper. */
  const drawPaper = (frame: Frame): void => {
    const { width, height } = frame;
    paper.width = width;
    paper.height = height;
    paperPen.fillStyle = '#000';
    paperPen.beginPath();
    for (const ring of LAND) {
      for (let i = 0; i < ring.length; i += 2) {
        const [x, y] = project(frame, [(ring[i + 1] as number) / 100, (ring[i] as number) / 100]);
        if (i === 0) paperPen.moveTo(x, y);
        else paperPen.lineTo(x, y);
      }
      paperPen.closePath();
    }
    paperPen.fill('evenodd');
    const image = paperPen.getImageData(0, 0, width, height);
    const solid = Array.from({ length: width * height }, (_, i) => (image.data[i * 4 + 3] as number) > 110);
    const near = (x: number, y: number, reach: number): boolean => {
      for (const [dx, dy] of [
        [reach, 0],
        [-reach, 0],
        [0, reach],
        [0, -reach],
      ] as const)
        if (x + dx >= 0 && x + dx < width && solid[(y + dy) * width + x + dx]) return true;
      return false;
    };
    for (let i = 0; i < solid.length; i++) {
      const [x, y] = [i % width, Math.floor(i / width)];
      const speck = (x * 7 + y * 13) % 11 === 0 && (x * 3 + y * 5) % 7 === 0;
      const tone = solid[i]
        ? LAND_TONE
        : near(x, y, 1)
          ? COAST
          : (near(x, y, 3) && (x + y) % 2 === 0) || speck
            ? SHOAL
            : PAPER;
      image.data.set([...tone, 255], i * 4);
    }
    paperPen.putImageData(image, 0, 0);
  };

  const draw = (scene: ChartScene, panels: Covered): void => {
    const ratio = window.devicePixelRatio || 1;
    const [w, h] = [window.innerWidth * ratio, window.innerHeight * ratio];
    const pixel = Math.max(1, Math.round(Math.min(w, h) / ROWS));
    const unit = pixel / ratio;
    const room: Room = {
      width: Math.ceil(w / pixel),
      height: Math.ceil(h / pixel),
      left: panels.left / unit,
      bottom: panels.bottom / unit,
      top: panels.top / unit,
    };
    // The close view moves in steps, so the coast is not redrawn every frame.
    const step = 4;
    const from: Place = [Math.round(scene.ship[0] / step) * step, Math.round(scene.ship[1] / step) * step];
    const frame = frameFor(room, from, scene.close);
    const key = JSON.stringify(frame);
    if (key !== drawn) {
      drawn = key;
      canvas.width = room.width;
      canvas.height = room.height;
      canvas.style.width = `${room.width * unit}px`;
      canvas.style.height = `${room.height * unit}px`;
      drawPaper(frame);
      for (const [id, label] of names) {
        const [x, y] = project(frame, PORTS[id].at);
        label.style.left = `${x * unit}px`;
        label.style.top = `${y * unit}px`;
        label.hidden = x < room.left || y > room.height - room.bottom || y < room.top;
        // Near the right-hand edge a name goes below and to the left instead.
        label.dataset.flipped = String(x * unit + label.offsetWidth + 10 > window.innerWidth);
      }
    }
    pen.drawImage(paper, 0, 0);

    const leg = scene.leg && findLeg(scene.leg.from, scene.leg.to);
    if (leg) {
      const track = trackOf(leg).map((place) => project(frame, place));
      pen.fillStyle = '#7d1f2b';
      let walked = 0;
      for (const [i, [x2, y2]] of track.slice(1).entries()) {
        const [x1, y1] = track[i] as readonly [number, number];
        const length = Math.hypot(x2 - x1, y2 - y1);
        for (let d = 0; d < length; d++, walked++)
          if (walked % 6 < 3)
            pen.fillRect(
              Math.round(x1 + ((x2 - x1) * d) / length),
              Math.round(y1 + ((y2 - y1) * d) / length),
              1,
              1,
            );
      }
    }
    for (const [id, label] of names) {
      const [x, y] = project(frame, PORTS[id].at).map(Math.round) as [number, number];
      const chosen = scene.leg?.to === id;
      pen.fillStyle = '#2b1712';
      pen.fillRect(x - 2, y - 2, 5, 5);
      pen.fillStyle = chosen ? '#e0793e' : scene.visited.includes(id) ? '#f6ead0' : '#b8393a';
      pen.fillRect(x - 1, y - 1, 3, 3);
      label.className = chosen ? 'chosen' : '';
    }
    const [sx, sy] = project(frame, scene.ship).map(Math.round) as [number, number];
    SHIP.forEach((row, y) => {
      [...row].forEach((dot, x) => {
        const ink = INK[dot];
        if (!ink) return;
        pen.fillStyle = ink;
        pen.fillRect(sx - 4 + x, sy - 8 + y, 1, 1);
      });
    });
  };
  return { draw };
};
