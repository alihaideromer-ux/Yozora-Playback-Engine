'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'index.html');
const port = Number(process.env.PORT || 8765);

http.createServer((req, res) => {
  if (req.url !== '/' && req.url !== '/index.html') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  fs.readFile(file, (error, body) => {
    if (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Could not read probe page: ' + error.message);
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(body);
  });
}).listen(port, '127.0.0.1', () => {
  console.log('Yozora IndexedDB probe: http://127.0.0.1:' + port + '/');
  console.log('Keep this terminal open while running the probe. Press Ctrl+C to stop.');
});
