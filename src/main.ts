import './styles.css';
import { ctx, navigate, hasSavedGame, loadSavedGame } from './ui/app.ts';
import { renderError } from './ui/screens.ts';
import './ui/game.ts';
import './ui/ending.ts';
import { mountDebug, mountErrorBanner } from './ui/debug.ts';
import { loadContent, ContentError } from './content.ts';
import { validateContent } from './validate.ts';
import { applySettings } from './settings.ts';

async function start(): Promise<void> {
  applySettings();
  const root = document.getElementById('app')!;
  try {
    ctx.content = await loadContent();
  } catch (err) {
    const file = err instanceof ContentError ? err.file : 'content';
    renderError(root, file, err instanceof Error ? err.message : String(err));
    return;
  }
  document.title = ctx.content.config.gameTitle;
  ctx.issues = validateContent(ctx.content);
  try {
    ctx.debug = new URLSearchParams(window.location.search).has('debug') || window.location.hash === '#debug';
  } catch {
    ctx.debug = false;
  }
  mountErrorBanner();
  if (ctx.debug) mountDebug();
  if (hasSavedGame()) ctx.state = loadSavedGame();
  else {
    const s = loadSavedGame();
    if (s && s.phase === 'ended') ctx.state = s;
  }
  navigate('title');
}

start();
