import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const index = read('index.html');
const styles = read('styles.css');
const analysis = read('src/gel/analysis.js').replace(/^export\s+/gm, '');
const boxes = read('src/gel/boxes.js').replace(/^export\s+/gm, '');
const rotate = read('src/image/rotate.js').replace(/^export\s+/gm, '');
const utif = read('vendor/UTIF.js');
let app = read('src/app.js');
app = app.replace(/^import[^\n]+\n/gm, '');
const inline = `<script>\n${utif}\n</script>\n<script>\n${analysis}\n${boxes}\n${rotate}\n${app}\n</script>`;
const output = index
  .replace('<link rel="stylesheet" href="./styles.css" />', `<style>\n${styles}\n</style>`)
  .replace('<script src="./vendor/UTIF.js"></script>', '')
  .replace('<script type="module" src="./src/app.js"></script>', inline);
fs.writeFileSync(path.join(root, 'WB多条带分析.html'), output, 'utf8');
console.log('built', path.join(root, 'WB多条带分析.html'));
