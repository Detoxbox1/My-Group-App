import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [sourceArg, destinationArg] = process.argv.slice(2);
if (!sourceArg || !destinationArg) {
  throw new Error('Usage: node scripts/prepare-android-web.mjs <expo-web-export> <android-assets-dir>');
}

const source = path.resolve(sourceArg);
const destination = path.resolve(destinationArg);
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });

async function patchTree(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) {
      await patchTree(file);
      continue;
    }
    if (!/\.(html|js|json|css)$/.test(item.name)) continue;
    let content = await readFile(file, 'utf8');
    content = content
      .replaceAll('"/_expo/', '"./_expo/')
      .replaceAll("'/_expo/", "'./_expo/")
      .replaceAll('`/_expo/', '`./_expo/')
      .replaceAll('"/_expo', '"./_expo')
      .replaceAll("'/_expo", "'./_expo")
      .replaceAll('`/_expo', '`./_expo')
      .replaceAll('"/assets/', '"./assets/')
      .replaceAll("'/assets/", "'./assets/")
      .replaceAll('href="/favicon.ico"', 'href="./favicon.ico"');
    if (item.name === 'index.html') {
      content = content.replace('<head>', '<head>\n    <base href="./" />');
    }
    await writeFile(file, content);
  }
}

await patchTree(destination);
console.log(`Prepared Android WebView assets at ${destination}`);
