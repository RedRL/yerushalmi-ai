// Explicit local pilot only. Keep the real session separate from the demo's /api cookie.
const key = require('node:fs').readFileSync(
  require('node:path').join(require('node:os').homedir(), '.yerushalmi-local-pilot'), 'utf8'
).trim();
if (!/^[a-f0-9]{64}$/.test(key)) throw Error('Missing local pilot credentials');
module.exports = {
  '^/pilot-api/': {
    target: 'https://api.yerushalmi.ai',
    secure: true,
    changeOrigin: true,
    cookiePathRewrite: { '/api': '/pilot-api' },
    rewrite: path => path.replace(/^\/pilot-api\//, '/api/'),
    bypass(req) {
      if (req.method === 'GET' && req.url === '/pilot-api/ready' &&
          req.headers.host === 'localhost:4222' && req.headers['sec-fetch-site'] === 'same-origin') {
        delete req.headers.cookie;
        return;
      }
      if (req.method !== 'POST' || req.headers.host !== 'localhost:4222' ||
          req.headers.origin !== 'http://localhost:4222' || req.headers['x-journey'] !== '1' ||
          !/^\/pilot-api\/(login|logout|inquiries|projects|delete|save|finish|link|collection|photo|photos|preview|previews|edit)$/.test(req.url)) {
        return false;
      }
      req.headers.origin = 'https://yerushalmi.ai';
      req.headers['x-local-pilot'] = key;
      const session = req.headers.cookie?.match(/(?:^|; *)journey=([\w.-]+)/);
      delete req.headers.cookie;
      if (session) req.headers.cookie = 'journey=' + session[1];
    },
  },
};
