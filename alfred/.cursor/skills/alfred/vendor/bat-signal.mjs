/**
 * Bat-signal console art — Joan Stark (jgs) via asciiart.website/art/1270
 * Shared by install.mjs and deploy.mjs
 */

const BAT_SIGNAL = [
  '                    ___',
  '          _,.--""```___```""--.,_',
  '       .-\'_,.--""```   ```""--.,_-.\'',
  '     .\'.-\'  _,     _   _     ,_  \'-.\'.',
  '    / / .-\'` /     \\\'-\'/     \\ `\'-. \\ \\',
  '   / / /    |      |   |      |    \\ \\ \\',
  '  ; ; ;      \\_  _/     \\_  _/      ; ; ;',
  ' | | |         ``         ``         | | |',
  ' | | |                               | | |',
  '  ; ; ;    .-.   .-.   .-.   .-.    ; ; ;',
  '   \\ \\ \\  (   \'.\'   \\ /   \'.\'   )  / / /',
  '    \\ \\ \'-.;         V         ;.-\' / /',
  'jgs  \'.\'-._ `                 ` _.-\'.\'',
  '       \'-._`\'--..,,,___,,,..--\'`_.-\'',
  '           `\'--..,,,___,,,..--\'`',
].join('\n');

const BAT_SIGNAL_LOST = [
  '                    ___',
  '          _,.--""```___```""--.,_',
  '       .-\'_,.--""```   ```""--.,_-.\'',
  '     .\'.-\'  _,     x   x     ,_  \'-.\'.',
  '    / / .-\'` /   SIGNAL LOST   \\ `\'-. \\ \\',
  '   / / /    |                  |    \\ \\ \\',
  '  ; ; ;      \\_              _/      ; ; ;',
  ' | | |         ``          ``         | | |',
  ' | | |                               | | |',
  '  ; ; ;    .-.             .-.    ; ; ;',
  '   \\ \\ \\  (                 )  / / /',
  '    \\ \\ \'-.;               ;.-\' / /',
  '       \'.\'-._ `         ` _.-\'.\'',
  '       \'-._`\'--..,,,___,,,..--\'`_.-\'',
  '           `\'--..,,,___,,,..--\'`',
].join('\n');

const SIGNAL_WIDTH = 42;

/**
 * @param {string} [subtitle] — e.g. CAVE READY, DEPLOY SIGNAL
 */
export function printBatSignal(subtitle = 'GOTHAM CALLS') {
  const text = subtitle.toUpperCase();
  const pad = Math.max(0, Math.floor((SIGNAL_WIDTH - text.length) / 2));

  console.log('');
  for (const line of BAT_SIGNAL.split('\n')) {
    console.log(line);
  }
  console.log('');
  console.log(`${' '.repeat(pad)}${text}`);
  console.log('');
}

export function printSignalLost(reason) {
  console.log('');
  for (const line of BAT_SIGNAL_LOST.split('\n')) {
    console.log(line);
  }
  console.log('');
  console.log(`${' '.repeat(7)}SIGNAL INTERRUPTED`);
  console.log('');
  if (reason) console.error(`  ${reason}`);
}
