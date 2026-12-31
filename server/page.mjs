import { createHash } from 'node:crypto'
import { brotliCompressSync,constants,gzipSync } from 'node:zlib'

function encoding(header='') {
  const weights=new Map()
  for(const part of header.toLowerCase().split(',')) {
    const [name,q]=part.trim().split(/\s*;\s*q\s*=\s*/)
    weights.set(name,Number(q??1))
  }
  const quality=name=>weights.get(name)??weights.get('*')??0
  const identity=weights.get('identity')??(weights.get('*')===0?0:undefined)
  const best=quality('br')>=quality('gzip')?'br':'gzip'
  if(quality(best)>0 && quality(best)>=(identity??0)) return best
  return identity===0?null:'identity'
}

// Only the static application shell is cacheable. All encodings share a weak validator.
export function servePage(html,local) {
  const onlinePage=page(html),localPage=local && page(local)
  return (req,res)=>{
    if(!['GET','HEAD'].includes(req.method)) return res.writeHead(404).end()
    if(req.url==='/') return onlinePage(req,res)
    if(req.url==='/local' && localPage) return localPage(req,res)
    return res.writeHead(404).end()
  }
}

function page(html) {
  const identity=Buffer.from(html)
  const bodies={identity,gzip:gzipSync(identity),
    br:brotliCompressSync(identity,{params:{[constants.BROTLI_PARAM_QUALITY]:4}})}
  const etag='W/"'+createHash('sha256').update(identity).digest('hex')+'"'
  const headers={'Cache-Control':'private, no-cache',Vary:'Accept-Encoding',ETag:etag}
  return (req,res)=>{
    const format=encoding(req.headers['accept-encoding'])
    if(!format) return res.writeHead(406,{Vary:'Accept-Encoding'}).end()
    const tags=(req.headers['if-none-match']??'').split(',').map(tag=>tag.trim().replace(/^W\//,''))
    if(tags.includes('*') || tags.includes(etag.slice(2))) return res.writeHead(304,headers).end()
    const body=bodies[format]
    res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8','Content-Length':body.length,
      ...(format==='identity'?{}:{'Content-Encoding':format})})
    return res.end(req.method==='HEAD'?undefined:body)
  }
}
