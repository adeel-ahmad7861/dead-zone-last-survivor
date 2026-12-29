import './ui/styles.css';
import { GameApp } from './GameApp';

function bootstrap(): void {
  const canvasContainer = document.getElementById('game-canvas-container');
  const uiRoot = document.getElementById('ui-root');

  const app = new GameApp(canvasContainer, uiRoot);
  void app.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
