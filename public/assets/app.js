// Entry module. Every module under app/ has loaded by the time this runs.

import { loadTheme } from './app/theme.js';
import { start, showStartupError } from './app/startup.js';

(async () => {
  loadTheme();
  await start();
})().catch(showStartupError);
