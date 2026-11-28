import http from 'node:http';
import worker from '../dist/server/index.js';
const server = http.createServer(async (req,res) => {
  try {
    const init = {method:req.method,headers:req.headers};
    if (!['GET','HEAD'].includes(req.method)) Object.assign(init,{body:req,duplex:'half'});
    const response = await worker.fetch(new Request('http://'+req.headers.host+req.url,init),process.env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {res.writeHead(500);res.end();}
});
server.listen(Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port')+1] : process.env.PORT || 5173),'0.0.0.0');
