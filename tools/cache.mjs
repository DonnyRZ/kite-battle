// Invoked inside the image only. Never cache credentials, API responses or third-party scripts.
import {readdir,readFile,writeFile} from 'node:fs/promises'
import {join,relative,sep} from 'node:path'
const revision=process.env.REVISION
if(!/^[a-f0-9]{40}$/.test(revision)) throw Error('Missing build revision')
const assets=['/']
for(const dir of ['web','shared']){
 for(const entry of await readdir(dir,{recursive:true,withFileTypes:true})){
 if(!entry.isFile()||!(/\.(js|css|webp|woff2|mp3|svg|png)$/i.test(entry.name))||entry.name==='sw.js')continue
 const path=join(entry.parentPath,entry.name)
 assets.push('/'+(dir==='web'?relative(dir,path):path).split(sep).join('/'))
 }
}
const worker=await readFile('web/sw.js','utf8')
await writeFile('web/sw.js','const manifest='+JSON.stringify({revision,assets:assets.sort()})+';\n'+worker)
