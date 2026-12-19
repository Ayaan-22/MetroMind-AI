import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
export const outputPath = resolve(root, '../metromind-2d.html');
const sharedThemePath = resolve(root, '../theme.css');
const localThemePath = resolve(root, 'css/theme.css');
const sharedThemeScriptPath = resolve(root, '../theme.js');
const localThemeScriptPath = resolve(root, 'js/theme.js');
const sharedRushHourPath = resolve(root, '../3d/js/rush-hour.js');
const localRushHourPath = resolve(root, 'js/rush-hour.js');
const sharedSelectPath = resolve(root, '../3d/js/select.js');
const localSelectPath = resolve(root, 'js/select.js');
const sharedSelectStylePath = resolve(root, '../3d/css/select.css');
const localSelectStylePath = resolve(root, 'css/select.css');
const normalize = text => text.replace(/\r\n/g, '\n');

export async function buildStandalone() {
  const [template, theme, themeScript, selectScript, selectStyle, css, bundle] = await Promise.all([
    readFile(resolve(root, 'index.html'), 'utf8'),
    readFile(localThemePath, 'utf8'),
    readFile(localThemeScriptPath, 'utf8'),
    readFile(localSelectPath, 'utf8'),
    readFile(localSelectStylePath, 'utf8'),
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
  const themeScriptTag = '<script src="js/theme.js"></script>';
  const selectScriptTag = '<script src="js/select.js"></script>';
  const selectStyleTag = '<link rel="stylesheet" href="css/select.css" />';
  const styleTag = '<link rel="stylesheet" href="css/styles.css" />';
  const scriptTag = '<script type="module" src="js/main.js"></script>';
  if (![themeTag, themeScriptTag, selectScriptTag, selectStyleTag, styleTag, scriptTag].every(tag => template.includes(tag))) {
    throw new Error('The modular entry point must contain the expected stylesheet and script tags.');
  }
  return normalize(template)
    .replace('<!doctype html>', '<!doctype html>\n<!-- Generated from 2d. Edit those sources, then run npm run build there. -->')
    .replace(themeScriptTag, () => `<script>\n${normalize(themeScript).trimEnd()}\n    </script>`)
    .replace(selectScriptTag, () => `<script>\n${normalize(selectScript).trimEnd()}\n    </script>`)
    .replace(themeTag, () => `<style>\n${normalize(theme).trimEnd()}\n    </style>`)
    .replace(selectStyleTag, () => `<style>\n${normalize(selectStyle).trimEnd()}\n    </style>`)
    .replace(styleTag, () => `<style>\n${normalize(css).trimEnd()}\n    </style>`)
    .replace(scriptTag, () => `<script>\n${normalize(bundle.outputFiles[0].text).trimEnd()}\n    </script>`);
}

export async function checkStandalone() {
  const [sharedTheme, localTheme, sharedThemeScript, localThemeScript, sharedRushHour, localRushHour, sharedSelect, localSelect, sharedSelectStyle, localSelectStyle, standalone] = await Promise.all([
    readFile(sharedThemePath, 'utf8'),
    readFile(localThemePath, 'utf8'),
    readFile(sharedThemeScriptPath, 'utf8'),
    readFile(localThemeScriptPath, 'utf8'),
    readFile(sharedRushHourPath, 'utf8'),
    readFile(localRushHourPath, 'utf8'),
    readFile(sharedSelectPath, 'utf8'),
    readFile(localSelectPath, 'utf8'),
    readFile(sharedSelectStylePath, 'utf8'),
    readFile(localSelectStylePath, 'utf8'),
    readFile(outputPath, 'utf8'),
  ]);
  return normalize(sharedTheme) === normalize(localTheme) &&
    normalize(sharedThemeScript) === normalize(localThemeScript) &&
    normalize(sharedRushHour) === normalize(localRushHour) &&
    normalize(sharedSelect) === normalize(localSelect) &&
    normalize(sharedSelectStyle) === normalize(localSelectStyle) &&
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
    await writeFile(localThemeScriptPath, await readFile(sharedThemeScriptPath, 'utf8'), 'utf8');
    await writeFile(localRushHourPath, await readFile(sharedRushHourPath, 'utf8'), 'utf8');
    await writeFile(localSelectPath, await readFile(sharedSelectPath, 'utf8'), 'utf8');
    await writeFile(localSelectStylePath, await readFile(sharedSelectStylePath, 'utf8'), 'utf8');
    await writeFile(outputPath, await buildStandalone(), 'utf8');
    console.log('Built ../metromind-2d.html from the modular sources.');
  }
}
