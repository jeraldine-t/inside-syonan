"""Bundle the exhibit into one Sites Worker with same-origin assets."""
import base64
import json
import mimetypes
from pathlib import Path

root = Path(__file__).resolve().parents[1]
assets = {}
for path in sorted((root / 'public').rglob('*')):
    if path.is_file():
        url = '/' + str(path.relative_to(root / 'public'))
        mime = mimetypes.guess_type(path)[0] or 'application/octet-stream'
        assets[url] = [mime, base64.b64encode(path.read_bytes()).decode('ascii')]

worker = (root / 'worker/index.js').read_text().replace('export default', 'const api =', 1)
worker += '\nconst assets = ' + json.dumps(assets, separators=(',', ':')) + ';\n'
worker += """
export default {
  async fetch(request, env, context) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) return api.fetch(request, env, context);
    if (!['GET','HEAD'].includes(request.method)) return new Response(null, {status:405});
    const entry = assets[['/', '/demo', '/demo/'].includes(path) ? '/index.html' : path];
    if (!Array.isArray(entry)) return new Response('Page unavailable', {status:404});
    const bytes = Uint8Array.from(atob(entry[1]), char => char.charCodeAt(0));
    return new Response(request.method === 'HEAD' ? null : bytes, {headers:{
      'content-type':entry[0], 'content-length':String(bytes.length),
      'x-content-type-options':'nosniff', 'cache-control':'private, no-cache'
    }});
  }
};
"""
out = root / 'dist/server/index.js'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(worker)
