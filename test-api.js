const http = require('http');

async function testApi() {
  const results = [];

  function fetch(path, options = {}) {
    return new Promise((resolve) => {
      const opts = {
        hostname: 'localhost',
        port: 3001,
        path: '/api' + path,
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...options.headers
        }
      };
      let body = '';
      const req = http.request(opts, (res) => {
        res.on('data', (chunk) => body += chunk);
        res.on('end', () => {
          try { resolve({ status: res.statusCode, data: JSON.parse(body), headers: res.headers }); }
          catch { resolve({ status: res.statusCode, data: body, headers: res.headers }); }
        });
      });
      req.on('error', (e) => resolve({ status: 0, error: e.message }));
      if (options.body) req.write(JSON.stringify(options.body));
      req.end();
    });
  }

  // 1. Login
  const loginRes = await fetch('/auth/login', { method: 'POST', body: { email: 'haru@test.com', password: 'Asdf@1234' } });
  const token = loginRes.headers['set-cookie']?.find(c => c.startsWith('ft_token='))?.split(';')[0].replace('ft_token=', '');
  const csrfToken = loginRes.headers['set-cookie']?.find(c => c.startsWith('csrf_token='))?.split(';')[0].replace('csrf_token=', '');
  results.push({ test: 'Login', ok: loginRes.status === 200, status: loginRes.status });

  // 2. Get User /me
  const meRes = await fetch('/auth/me', { headers: { Cookie: 'ft_token=' + token } });
  results.push({ test: 'Get User /me', ok: meRes.status === 200, status: meRes.status });

  // 3. Get Items
  const itemsRes = await fetch('/items?limit=5');
  results.push({ test: 'Get Items', ok: itemsRes.status === 200, status: itemsRes.status, count: itemsRes.data.items?.length });

  // 4. Verify curr field in items (Bug #3 fix verification)
  const item = itemsRes.data.items?.[0];
  if (item) {
    const hasCurr = typeof item.curr === 'number';
    results.push({ test: 'Item has curr field', ok: hasCurr, status: hasCurr ? 'OK' : 'MISSING' });
  }

  // 5. Search Items
  const searchRes = await fetch('/items?search=card&limit=3');
  results.push({ test: 'Search Items', ok: searchRes.status === 200, status: searchRes.status, count: searchRes.data.items?.length });

  // 6. IP multi-filter with count (Bug #5 fix verification)
  const multiIpRes = await fetch('/items?ip=blackpink,genshin-impact&limit=5');
  if (multiIpRes.status === 200) {
    const mainCount = multiIpRes.data.items?.length || 0;
    const totalPages = multiIpRes.data.pagination?.totalPages;
    results.push({ test: 'Multi-IP filter + pagination', ok: mainCount <= 5, status: mainCount + '/' + (multiIpRes.data.pagination?.total || '?') + ' total, ' + totalPages + ' pages' });
  } else {
    results.push({ test: 'Multi-IP filter + pagination', ok: false, status: multiIpRes.status });
  }

  // 7. Get Categories
  const catsRes = await fetch('/categories');
  results.push({ test: 'Get Categories', ok: catsRes.status === 200, status: catsRes.status, count: catsRes.data.categories?.length });

  // 8. Create Item with mode field (Bug #2 fix verification)
  const createRes = await fetch('/items', {
    method: 'POST',
    body: { type: 'Photocard', title: 'Test Card Fixed', price: '1000', currency: 'VND', priceValue: 1000, mode: 'single' },
    headers: { Cookie: 'ft_token=' + token + '; csrf_token=' + csrfToken, 'x-csrf-token': csrfToken }
  });
  results.push({ test: 'Create Item (with mode)', ok: createRes.status === 201, status: createRes.status });

  // 9. Verify curr in created item
  if (createRes.data.item) {
    const hasCurr = typeof createRes.data.item.curr === 'number';
    results.push({ test: 'Created item has curr field', ok: hasCurr, status: hasCurr ? createRes.data.item.curr : 'MISSING' });
  }

  // 10. Get Favorites
  const favRes = await fetch('/favorites', { headers: { Cookie: 'ft_token=' + token } });
  results.push({ test: 'Get Favorites', ok: favRes.status === 200, status: favRes.status, count: favRes.data.favorites?.length });

  // 11. Get Notifications (Bug #1 fix verification - was 404)
  const notifRes = await fetch('/notifications', { headers: { Cookie: 'ft_token=' + token } });
  results.push({ test: 'Get Notifications [FIXED]', ok: notifRes.status === 200, status: notifRes.status, count: notifRes.data.notifications?.length });

  // 12. Get Notifications Unread Count
  const unreadRes = await fetch('/notifications/unread-count', { headers: { Cookie: 'ft_token=' + token } });
  results.push({ test: 'Notifications Unread Count', ok: unreadRes.status === 200, status: unreadRes.status, count: unreadRes.data.count });

  // 13. Get Seller Reviews
  const reviewsRes = await fetch('/reviews/seller/1');
  results.push({ test: 'Get Seller Reviews', ok: reviewsRes.status === 200, status: reviewsRes.status });

  // 14. Get Daily Usage
  const dailyRes = await fetch('/daily/usage', { headers: { Cookie: 'ft_token=' + token } });
  results.push({ test: 'Get Daily Usage', ok: dailyRes.status === 200, status: dailyRes.status });

  // 15. Get IPs
  const ipsRes = await fetch('/ips');
  results.push({ test: 'Get IPs', ok: ipsRes.status === 200, status: ipsRes.status, count: ipsRes.data.ips?.length });

  // 16. Get Tags
  const tagsRes = await fetch('/tags');
  results.push({ test: 'Get Tags', ok: tagsRes.status === 200, status: tagsRes.status, count: tagsRes.data.tags?.length });

  // Summary
  console.log('=== API Test Results (After Fixes) ===');
  let passed = 0, failed = 0;
  for (const r of results) {
    const icon = r.ok ? 'PASS' : 'FAIL';
    if (r.ok) passed++; else failed++;
    const extra = r.count !== undefined ? 'count=' + r.count : r.status || '';
    console.log(icon + ' ' + r.test + ': ' + extra);
  }
  console.log('---');
  console.log('Passed:', passed, '/', results.length);
  if (failed > 0) console.log('FAILED:', failed);
}

testApi().catch(e => console.error('Test failed:', e));
