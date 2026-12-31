import {useState,useRef} from "react";
import {doc,runTransaction} from "firebase/firestore";
import {db} from "./firebase";
import {conferirRetornos} from "./fiscal/retornos.mjs";
const money=n=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const btn={background:"#2a7a4a",color:"#fff",border:0,borderRadius:7,padding:"10px 14px",cursor:"pointer"};
export function ImportarRetornos({registros,pacientes,titulares,setRegistros}){
 const [manifesto,setManifesto]=useState(null);
 const [linhas,setLinhas]=useState([]);
 const [ocupado,setOcupado]=useState(false);
 const [msg,setMsg]=useState("");
 const [concluido,setConcluido]=useState(false);
 const lock=useRef(false);
 async function ler(e){
  const f=e.target.files?.[0];e.target.value="";if(!f||lock.current)return;
  lock.current=true;setOcupado(true);setManifesto(null);setLinhas([]);setConcluido(false);setMsg("");
  try{
   if(f.size>1024*1024)throw Error("MANIFESTO_INVALIDO");
   const b=JSON.parse(await f.text());const resultado=await conferirRetornos(b,registros,pacientes,titulares);
   setManifesto(b);setLinhas(resultado);setMsg(resultado.length+" vínculos conferidos. Nenhuma alteração gravada ainda.");
  }catch{setMsg("Arquivo ou dados divergentes. Nenhum pagamento alterado. Confira se os cadastros terminaram de carregar.")}
  finally{lock.current=false;setOcupado(false)}
 }
 async function gravar(){
  if(!manifesto||lock.current||concluido)return;
  if(!window.confirm("Registrar "+manifesto.notas.length+" NFS-e como emitidas nos pagamentos conferidos, total "+money(manifesto.totalCentavos)+"? Esta ação altera apenas a marcação fiscal. Não emite novas notas. Confirme que o arquivo veio do conferidor local."))return;
  lock.current=true;setOcupado(true);setMsg("");
  try{
   const previa=await conferirRetornos(manifesto,registros,pacientes,titulares);
   const resultado=await runTransaction(db,async tx=>{
    const refs=new Map();
    for(const l of previa){
     for(const [col,id] of [["pagamentos",l.item.id],["pacientes",l.item.pacienteId],["titulares",l.pagamento.titularId]]){
      if(typeof id==="string"&&id){const ref=doc(db,col,id);refs.set(ref.path,ref)}
     }
    }
    const snaps=await Promise.all([...refs.values()].map(ref=>tx.get(ref)));
    if(snaps.some(s=>!s.exists()))throw Error("REGISTROS_DIVERGENTES");
    const rs=[],ps=[],ts=[];
    for(const s of snaps){const d={...s.data(),id:s.id};const col=s.ref.parent.id;if(col==="pagamentos")rs.push(d);else if(col==="pacientes")ps.push(d);else if(col==="titulares")ts.push(d)}
    const conferidas=await conferirRetornos(manifesto,rs,ps,ts);
    let novos=0;
    for(const l of conferidas){if(!l.jaMarcada){tx.update(doc(db,"pagamentos",l.item.id),{nfEmitida:true});novos++}}
    return {novos,total:conferidas.length};
   });
   const ids=new Set(manifesto.notas.map(n=>n.id));
   setRegistros(prev=>prev.map(r=>ids.has(r.id)?{...r,nfEmitida:true}:r));
   setConcluido(true);setMsg(resultado.total+" pagamentos marcados como emitidos ("+resultado.novos+" atualizados agora). Nenhuma nota nova emitida.");
  }catch{setMsg("Gravação não confirmada. Atualize a lista e confira as marcações antes de tentar novamente. Não reexecute a emissão.")}
  finally{lock.current=false;setOcupado(false)}
 }
 return <section style={{background:"#fff",border:"1px solid #c8ddd0",borderRadius:12,padding:16}}>
  <strong>Registrar notas já autorizadas</strong>
  <p style={{fontSize:13}}>Importe Ciriani-retornos-v014.json, Ciriani-retornos-34-a-37.json ou Ciriani-retornos-v018-*.json, gerado pelo motor fiscal local. Confira os vínculos antes de marcar os pagamentos. Nenhuma emissão será feita. Os números e chaves ficam preservados no arquivo privado; o banco atual recebe apenas a marcação de emitida.</p>
  <input type="file" accept=".json,application/json" aria-label="Importar retornos autorizados" disabled={ocupado} onChange={ler}/>
  {!!linhas.length&&<><div style={{maxHeight:350,overflowY:"auto",margin:"12px 0"}}><table style={{width:"100%",fontSize:13,borderCollapse:"collapse"}}><thead><tr><th align="left">NFS-e</th><th align="left">Paciente</th><th align="right">Valor</th><th align="left">Situação</th></tr></thead><tbody>{linhas.map(l=><tr key={l.item.id}><td style={{padding:6}}>{l.nota.numero}</td><td>{l.item.nome}</td><td align="right">{money(l.nota.valorCentavos)}</td><td style={{padding:6}}>{concluido||l.jaMarcada?"Marcada":"Conferida"}</td></tr>)}</tbody></table></div><p><strong>{linhas.length} notas · {money(manifesto.totalCentavos)}</strong></p><button type="button" style={btn} disabled={ocupado||concluido} onClick={gravar}>{concluido?"Registro concluído":ocupado?"Gravando...":"Marcar "+linhas.length+" pagamentos como emitidos"}</button></>}
  {msg&&<p role="status" style={{fontSize:13}}>{msg}</p>}
 </section>
}
