const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const root = path.join(__dirname, 'dist');
const port = Number(process.env.PORT) || 5173;
const host = process.env.HOST || '0.0.0.0';
const logFile = path.join(__dirname, 'serve-dist.log');
const errFile = path.join(__dirname, 'serve-dist.err.log');

const log = (message) => {
  fs.appendFileSync(logFile, `${new Date().toISOString()} ${message}\n`);
};

const logError = (message) => {
  fs.appendFileSync(errFile, `${new Date().toISOString()} ${message}\n`);
};

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const sendFile = (res, filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  const type = mimeTypes[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  });
};

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || host}`);
  let pathname = decodeURIComponent(requestUrl.pathname);
  if (pathname === '/') pathname = '/index.html';

  const requestedPath = path.normalize(path.join(root, pathname));
  if (!requestedPath.startsWith(root)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(requestedPath, (err, stats) => {
    if (!err && stats.isFile()) {
      sendFile(res, requestedPath);
      return;
    }

    if (pathname !== '/index.html') {
      sendFile(res, path.join(root, 'index.html'));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });
});

server.on('error', (error) => {
  logError(`server error: ${error?.stack || error}`);
});

process.on('uncaughtException', (error) => {
  logError(`uncaughtException: ${error?.stack || error}`);
  process.exit(1);
});

process.on('unhandledRejection', (error) => {
  logError(`unhandledRejection: ${error?.stack || error}`);
});

server.listen(port, host, () => {
  log(`Serving ${root} on http://${host}:${port}`);
});
