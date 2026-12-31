import {useState,useRef} from "react";
import {doc,runTransaction} from "firebase/firestore";
import {db} from "./firebase";
import {normalizarEndereco,compararEndereco} from "./fiscal/endereco.mjs";
const campos=[["cep","CEP"],["logradouro","Rua / avenida"],["numero","Número"],["complemento","Complemento (opcional)"],["bairro","Bairro"],["cidade","Cidade"],["estado","UF"]];
const input={width:"100%",boxSizing:"border-box",padding:10,border:"1px solid #c8ddd0",borderRadius:7,marginTop:4,fontSize:14};
export function EditarEndereco({paciente,onSaved,onClose}){
 const [f,setF]=useState(()=>Object.fromEntries(campos.map(([k])=>[k,String(paciente[k]??"")]))),[erro,setErro]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 async function salvar(e){
  e.preventDefault();if(lock.current)return;
  let dados;try{dados=normalizarEndereco(f)}catch(e){setErro(e.message);return}
  lock.current=true;setBusy(true);setErro("");
  try{
   await runTransaction(db,async tx=>{
    const ref=doc(db,"pacientes",paciente.id),snap=await tx.get(ref);
    if(!snap.exists()||!compararEndereco(paciente,snap.data()))throw Error("CADASTRO_ALTERADO");
    tx.update(ref,dados);
   });
   onSaved(paciente.id,dados);
  }catch(e){setErro(e?.message==="CADASTRO_ALTERADO"?"O cadastro mudou. Feche e atualize a página antes de tentar novamente.":"Não foi possível confirmar a alteração. Confira a conexão e o acesso.")}
  finally{lock.current=false;setBusy(false)}
 }
 return <div role="dialog" aria-modal="true" aria-label="Editar endereço do paciente" style={{position:"fixed",inset:0,background:"rgba(0,0,0,.48)",zIndex:1200,display:"flex",justifyContent:"center",alignItems:"center",padding:16}}>
  <form onSubmit={salvar} style={{background:"#fff",borderRadius:14,padding:20,width:"100%",maxWidth:460,maxHeight:"90vh",overflowY:"auto",fontFamily:"sans-serif",color:"#1a3a2a",boxSizing:"border-box"}}>
   <h3 style={{margin:"0 0 8px"}}>Editar endereço</h3><strong>{paciente.nome}</strong>
   <p style={{fontSize:13,lineHeight:1.5}}>Informe o endereço brasileiro correto, conforme os Correios. Somente os campos de endereço serão alterados. Notas já autorizadas não serão modificadas.</p>
   <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
   {campos.map(([k,l])=><label key={k} style={{fontSize:13,gridColumn:["logradouro","complemento"].includes(k)?"1/-1":"auto"}}>{l}<input style={input} value={f[k]} required={k!=="complemento"} maxLength={k==="estado"?2:k==="cep"?9:120} inputMode={k==="cep"?"numeric":undefined} disabled={busy} onChange={e=>{setF(s=>({...s,[k]:e.target.value}));setErro("")}}/></label>)}
   </div>
   {erro&&<p role="alert" style={{color:"#a33",fontSize:13}}>{erro}</p>}
   <div style={{display:"flex",gap:8,marginTop:16}}><button type="submit" disabled={busy} style={{flex:1,padding:12,border:0,borderRadius:8,background:"#2a7a4a",color:"#fff",fontWeight:700}}>{busy?"Salvando...":"Salvar endereço"}</button><button type="button" disabled={busy} onClick={onClose} style={{padding:12,border:"1px solid #c8ddd0",borderRadius:8,background:"#fff"}}>Cancelar</button></div>
  </form>
 </div>
}
