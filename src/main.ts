import { GAME_H, GAME_W } from './constants';
import { KickfallGame } from './game';

const canvas = document.getElementById('game') as HTMLCanvasElement;

function fitCanvas(): void {
  const pad = 24;
  const scale = Math.max(1, Math.floor(Math.min((window.innerWidth - pad) / GAME_W, (window.innerHeight - pad) / GAME_H)));
  const cssScale = scale >= 2 ? scale : Math.min((window.innerWidth - pad) / GAME_W, (window.innerHeight - pad) / GAME_H);
  canvas.style.width = `${Math.round(GAME_W * cssScale)}px`;
  canvas.style.height = `${Math.round(GAME_H * cssScale)}px`;
}

fitCanvas();
window.addEventListener('resize', fitCanvas);

const game = new KickfallGame(canvas);
game.start();

(window as unknown as { __KICKFALL__: KickfallGame }).__KICKFALL__ = game;
