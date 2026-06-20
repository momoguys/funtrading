const http = require('http');
const fs = require('fs');
const path = require('path');

const jar = {};

function request(options, body = null, rawBody = null) {
  return new Promise((resolve, reject) => {
    const cookieHeader = Object.entries(jar).map(([k,v]) => `${k}=${v}`).join('; ');
    const req = http.request({
      hostname: 'localhost',
      port: 3001,
      path: options.path,
      method: options.method || 'GET',
      headers: { ...(options.headers || {}), 'Cookie': cookieHeader }
    }, (res) => {
      let data = [];
      res.on('data', chunk => data.push(chunk));
      res.on('end', () => {
        const body = Buffer.concat(data).toString();
        const cookies = res.headers['set-cookie'] || [];
        cookies.forEach(c => {
          const match = c.match(/^([^=]+)=([^;]+)/);
          if (match) jar[match[1]] = match[2];
        });
        resolve({ status: res.statusCode, body, headers: res.headers });
      });
    });
    req.on('error', reject);
    if (rawBody) req.write(rawBody);
    else if (body) req.write(body);
    req.end();
  });
}

(async () => {
  try {
    const r1 = await request({ path: '/' });
    console.log('[1] GET / status:', r1.status);
    console.log('[1] Cookies:', Object.keys(jar));

    const csrf = jar['csrf_token'] || '';
    const loginBody = JSON.stringify({ email: 'ui@test.com', password: 'ui123456' });
    const r2 = await request({
      path: '/api/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf }
    }, loginBody);
    console.log('[2] Login status:', r2.status);
    console.log('[2] Login response:', r2.body.substring(0, 300));
    console.log('[2] Cookies after login:', Object.keys(jar));

    const testImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

    const boundary = '----TestBoundary12345';
    const crlf = '\r\n';
    const part1 = `--${boundary}${crlf}Content-Disposition: form-data; name="to"${crlf}${crlf}2${crlf}`;
    const part2 = `--${boundary}${crlf}Content-Disposition: form-data; name="image"; filename="test.png"${crlf}Content-Type: image/png${crlf}${crlf}`;
    const ending = `${crlf}--${boundary}--${crlf}`;
    const formBody = Buffer.concat([
      Buffer.from(part1, 'utf8'),
      Buffer.from(part2, 'utf8'),
      testImage,
      Buffer.from(ending, 'utf8')
    ]);

    const csrf2 = jar['csrf_token'] || '';
    console.log('[3] CSRF token:', csrf2.substring(0, 20) + '...');
    console.log('[3] Session:', jar['connect.sid'] ? 'exists' : 'MISSING');

    const r3 = await request({
      path: '/api/messages/image',
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'x-csrf-token': csrf2
      }
    }, null, formBody);
    console.log('[3] Upload status:', r3.status);
    console.log('[3] Upload response:', r3.body);
  } catch (e) {
    console.error('Error:', e.message);
  }
})();
