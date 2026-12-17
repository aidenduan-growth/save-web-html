const fs=require('node:fs'), path=require('node:path'), {spawnSync}=require('node:child_process');
const [url,dir,mode='both',size]=process.argv.slice(2);
if(!dir||!['both','pc','mobile'].includes(mode)||size&&(mode==='both'||!/^\d{3,4}x\d{3,4}$/.test(size)))
 throw Error('node save.cjs URL OUTPUT_DIR [both|pc|mobile] [WIDTHxHEIGHT for single mode]');
const site=new URL(url);
if(!/^https?:$/.test(site.protocol)||site.username||site.password)throw Error('Use HTTP(S) without credentials');
fs.mkdirSync(dir,{recursive:true});
for(const type of mode==='both'?['pc','mobile']:[mode]){
 const [w,h]=(size||(type==='pc'?'1440x900':'400x1238')).split('x');
 const stem=site.hostname.replace(/[^a-z0-9.-]/gi,'_')+'-'+type;
 let out=path.resolve(dir,stem+'.html');
 for(let n=2;fs.existsSync(out);n++)out=path.resolve(dir,stem+'-'+n+'.html');
 const result=spawnSync(process.execPath,[path.join(__dirname,'capture.cjs'),site.href,out,w,h,type],{stdio:'inherit',timeout:300000});
 if(result.status!==0){console.error(type,result.error||result.signal||'failed');process.exitCode=1}
 else console.log(out,fs.statSync(out).size,'bytes');
}
