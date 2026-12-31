import {dataValida} from "./revisao-simples.mjs";
export function textoFingerprint(x){return JSON.stringify([x.id,x.nome,x.data,x.valor,x.qtd,x.profissional,x.pacienteId,x.tomador])}

export async function fingerprint(x){const bytes=new TextEncoder().encode(textoFingerprint(x));const hash=await globalThis.crypto.subtle.digest("SHA-256",bytes);return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("")}

export function idsBackup(b){
 if(!b||b.versao!=="0.9.3"||!Array.isArray(b.revisoes)||b.revisoes.length<1||b.revisoes.length>1000)throw Error("ARQUIVO_INVALIDO");
 const ids=new Set();
 for(const r of b.revisoes){
  if(!r||typeof r.id!=="string"||!/^[A-Za-z0-9_-]{1,150}$/.test(r.id)||ids.has(r.id)||r.confirmada!==true||typeof r.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(r.fingerprint)||!r.dados||typeof r.dados!=="object"||Array.isArray(r.dados)||Object.keys(r.dados).some(k=>!["competencia","dataSessao"].includes(k)))throw Error("ARQUIVO_INVALIDO");
  ids.add(r.id);
 }
 return [...ids];
}

export async function restaurarBackup(b,itens,hoje,hash=fingerprint){
 const ids=idsBackup(b),dados=Object.create(null),confirmadas=Object.create(null);
 if(itens.length!==ids.length||new Set(itens.map(x=>x.id)).size!==ids.length)throw Error("REGISTROS_DIVERGENTES");
 const mapa=new Map(itens.map(x=>[x.id,x]));
 const ordenados=[];
 for(const r of b.revisoes){
  const x=mapa.get(r.id);if(!x||await hash(x)!==r.fingerprint)throw Error("REGISTROS_DIVERGENTES");
  const d=r.dados;
  if(!dataValida(d.competencia,hoje)||!Number.isInteger(x.qtd)||x.qtd<1||x.qtd>8||!Number.isSafeInteger(x.valor)||x.valor<=0)throw Error("DADOS_INVALIDOS");
  const data=typeof x.data==="string"?x.data.split("/").reverse().join("-"):"";
  if(!dataValida(data,hoje)|| (x.qtd===1?d.dataSessao!==data:Object.hasOwn(d,"dataSessao")))throw Error("DADOS_INVALIDOS");
  dados[x.id]={competencia:d.competencia,...(x.qtd===1?{dataSessao:data}:{})};confirmadas[x.id]=true;ordenados.push(x);
 }
 return {itens:ordenados,dados,confirmadas};
}

export async function criarBackup(itens,dados,confirmadas,hoje){
 const revisoes=[];
 for(const x of itens){if(confirmadas[x.id]!==true)continue;const d=dados[x.id]||{};revisoes.push({id:x.id,dados:{competencia:d.competencia,...(x.qtd===1?{dataSessao:d.dataSessao}:{})},confirmada:true,fingerprint:await fingerprint(x)})}
 const b={versao:"0.9.3",criadoEm:new Date().toISOString(),revisoes};
 await restaurarBackup(b,itens.filter(x=>confirmadas[x.id]===true),hoje);
 return b;
}
