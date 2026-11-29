"""Bundle the exhibit into one Sites Worker with same-origin assets."""
import base64
import gzip
import io
import json
from PIL import Image
import mimetypes
from pathlib import Path

root = Path(__file__).resolve().parents[1]
assets = {}
for path in sorted((root / 'public').rglob('*')):
    if path.is_file():
        url = '/' + path.relative_to(root / 'public').as_posix()
        shell = {'/index.html','/app.js','/photo-visit.js','/scene.js','/characters.js','/ration-card.js','/guide-language.js','/voice.js','/style.css','/assets/weather.js'}
        story = {'/assets/story/provisions.webp','/assets/story/hopscotch.webp','/assets/story/supper.webp'}
        spatial = {f'/assets/{name}' for name in ('three.js','loader.js','geometry-utils.js','people.js','cast-skin.js','anatomical-cast.js','full-cast.js','household.js','street.js','neighbourhood.js','route.js','pantry.js','ration-card.jpg','kitchen.glb')}
        if (url.startswith('/assets/photo/pano-') and path.stem not in {'pano-shelter','pano-newyear'}) or url.endswith(('lane-walk.webp','milk-last-drop.webp')) or (url not in shell | story | spatial and not url.startswith(('/assets/photo/','/assets/faces/','/sounds/'))):
            continue
        mime = {'.js':'text/javascript','.wav':'audio/wav','.webp':'image/webp'}.get(path.suffix) or mimetypes.guess_type(path)[0] or 'application/octet-stream'
        payload = path.read_bytes()
        if url.startswith('/assets/faces/'):
            with Image.open(path) as portrait:
                portrait.thumbnail((768,768), Image.Resampling.LANCZOS)
                stream = io.BytesIO()
                portrait.save(stream, 'WEBP', quality=85, method=4)
                payload, mime = stream.getvalue(), 'image/webp'
        zipped = path.suffix in {'.js','.glb'}
        if zipped:
            payload = gzip.compress(payload, compresslevel=9, mtime=0)
        assets[url] = [mime, base64.b64encode(payload).decode('ascii'), zipped]

worker = (root / 'worker/index.js').read_text(encoding='utf-8').replace('export default', 'const api =', 1)
character_rules = (root/'public/characters.js').read_text(encoding='utf-8').replace('export ', '')
worker = character_rules + '\n' + worker.replace("import {speaker,characterCue} from '../public/characters.js';\n", '')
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
    const headers={
      'content-type':entry[0], 'content-length':String(bytes.length),
      'x-content-type-options':'nosniff', 'cache-control':'private, no-cache'
    };
    const head=request.method==='HEAD';
    if(entry[2]){
      delete headers['content-length'];
      return new Response(head?null:new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),{headers});
    }
    return new Response(head?null:bytes,{headers});
  }
};
"""
out = root / 'dist/server/index.js'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(worker, encoding='utf-8')
