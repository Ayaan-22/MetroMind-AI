import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
export const outputPath = resolve(root, '../metromind-2d.html');
const sharedThemePath = resolve(root, '../theme.css');
const localThemePath = resolve(root, 'css/theme.css');
const sharedRushHourPath = resolve(root, '../3d/js/rush-hour.js');
const localRushHourPath = resolve(root, 'js/rush-hour.js');
const normalize = text => text.replace(/\r\n/g, '\n');

export async function buildStandalone() {
  const [template, theme, css, bundle] = await Promise.all([
    readFile(resolve(root, 'index.html'), 'utf8'),
    readFile(localThemePath, 'utf8'),
    readFile(resolve(root, 'css/styles.css'), 'utf8'),
    build({
      absWorkingDir: root,
      entryPoints: ['js/main.js'],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      charset: 'utf8',
      write: false,
    }),
  ]);
  const themeTag = '<link rel="stylesheet" href="css/theme.css" />';
  const styleTag = '<link rel="stylesheet" href="css/styles.css" />';
  const scriptTag = '<script type="module" src="js/main.js"></script>';
  if (!template.includes(themeTag) || !template.includes(styleTag) || !template.includes(scriptTag)) {
    throw new Error('The modular entry point must contain the expected stylesheet and script tags.');
  }
  return normalize(template)
    .replace('<!doctype html>', '<!doctype html>\n<!-- Generated from 2d. Edit those sources, then run npm run build there. -->')
    .replace(themeTag, () => `<style>\n${normalize(theme).trimEnd()}\n    </style>`)
    .replace(styleTag, () => `<style>\n${normalize(css).trimEnd()}\n    </style>`)
    .replace(scriptTag, () => `<script>\n${normalize(bundle.outputFiles[0].text).trimEnd()}\n    </script>`);
}

export async function checkStandalone() {
  const [sharedTheme, localTheme, sharedRushHour, localRushHour, standalone] = await Promise.all([
    readFile(sharedThemePath, 'utf8'),
    readFile(localThemePath, 'utf8'),
    readFile(sharedRushHourPath, 'utf8'),
    readFile(localRushHourPath, 'utf8'),
    readFile(outputPath, 'utf8'),
  ]);
  return normalize(sharedTheme) === normalize(localTheme) &&
    normalize(sharedRushHour) === normalize(localRushHour) &&
    normalize(standalone) === await buildStandalone();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    if (!await checkStandalone()) {
      console.error('Standalone HTML or a shared asset is out of sync. Run npm run build in 2d.');
      process.exitCode = 1;
    } else {
      console.log('Standalone HTML matches the modular HTML, CSS and JavaScript.');
    }
  } else {
    await writeFile(localThemePath, await readFile(sharedThemePath, 'utf8'), 'utf8');
    await writeFile(localRushHourPath, await readFile(sharedRushHourPath, 'utf8'), 'utf8');
    await writeFile(outputPath, await buildStandalone(), 'utf8');
    console.log('Built ../metromind-2d.html from the modular sources.');
  }
}
