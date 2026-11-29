"""Render the 24 transparent walking poses from the articulated exhibit cast."""
from playwright.sync_api import sync_playwright
from PIL import Image
from pathlib import Path
import io,base64
root=Path(__file__).resolve().parents[1]/'public'
src="""<script type=module>
import * as T from '/assets/three.js';import {makePerson} from '/assets/people.js';
const r=new T.WebGLRenderer({alpha:true,antialias:true});r.setSize(128,192);const w=new T.Scene();w.add(new T.HemisphereLight(0xfff1db,0xb19a82,1.75));const l=new T.DirectionalLight(0xffe2b8,2);l.position.set(-3,4,2);w.add(l);
const c=new T.OrthographicCamera(-.58,.58,.92,-.82,.01,10);c.position.set(0,.80,3);c.lookAt(0,.80,0);
const p=makePerson('passer',[0x998568,0x575a4f]);w.add(p.actor);await p.ready;p.actor.rotation.y=1.30;
window.frame=i=>{p.walk(i/24,1,.90);r.render(w,c);return r.domElement.toDataURL().split(',')[1]};</script>"""
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']);g=b.new_page()
 def send(rt):
  path=rt.request.url.split('local.test/')[-1]
  if not path:return rt.fulfill(body=src,content_type='text/html')
  return rt.fulfill(path=root/path)
 g.route('https://local.test/**',send);g.goto('https://local.test/');g.wait_for_function('typeof window.frame==="function"')
 canvas=Image.new('RGBA',(128*24,192))
 for i in range(24):canvas.paste(Image.open(io.BytesIO(base64.b64decode(g.evaluate('i=>frame(i)',i)))),(i*128,0))
 canvas.save(root/'assets/photo/lane-walk.webp',quality=92);b.close()
