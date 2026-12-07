import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const demoRoot = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.resolve(demoRoot, '../docs');
const port = Number(process.env.PORT ?? 4173);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wgsl': 'text/plain; charset=utf-8',
  '.purs': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url ?? '/').split('?')[0];
  let relPath = urlPath.replace(/^\/+/, '');
  if (relPath === '') relPath = 'index.html';

  let fullPath = path.resolve(docsDir, relPath);
  if (!fullPath.startsWith(docsDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // Redirect `/particles` -> `/particles/` so relative `./dist/...` paths resolve cleanly
  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
    if (!urlPath.endsWith('/')) {
      res.writeHead(301, { Location: `${urlPath}/` });
      res.end();
      return;
    }
    fullPath = path.join(fullPath, 'index.html');
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`purwgsl Showcase Mosaic running at http://127.0.0.1:${port}`);
});
