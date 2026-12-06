import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const project = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(process.argv[2] || join(project, 'dist', 'aerive'));
await mkdir(join(output, 'sterna'), { recursive: true });
await cp(join(project, 'assets'), join(output, 'assets'), { recursive: true });

// The same frontend runs with Node/SQLite locally and the portfolio's public API online.
// Only the two public entry points opt in to the hosted service.
for (const [source, target] of [['index.html', 'index.html'], ['assets/sterna/index.html', 'sterna/index.html']]) {
  const html = await readFile(join(project, source), 'utf8');
  const configScript = /<script src="([^"]*assets\/zh\/site\.js)"><\/script>/;
  if (!configScript.test(html)) throw new Error('Missing site configuration script in ' + source);
  await writeFile(join(output, target), html.replace(configScript, '<script data-portfolio src="$1"></script>'));
}
console.log(output);
