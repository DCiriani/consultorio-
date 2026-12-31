import {useState,useRef} from "react";
import {collection,doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {db} from "./firebase";
import {prepararManual,mesmosDados} from "./fiscal/manual.mjs";
const hojeBR=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).filter(p=>["year","month","day"].includes(p.type)).reduce((a,p)=>({...a,[p.type]:p.value}),{});
const hoje=()=>{const h=hojeBR();return h.year+"-"+h.month+"-"+h.day};
const field={width:"100%",boxSizing:"border-box",padding:9,border:"1px solid #c8ddd0",borderRadius:7,marginTop:4,fontSize:14};
const btn={padding:"9px 12px",border:0,borderRadius:7,background:"#2a7a4a",color:"#fff",cursor:"pointer",fontWeight:600};
export function PagamentoManual({paciente,titulares,registros,setRegistros,showT}){
 const [aberto,setAberto]=useState(false),[ocupado,setOcupado]=useState(false),[erro,setErro]=useState("");
 const inicial=()=>({data:hoje(),valor:paciente.valorHabitualPagamento||"",qtd:/^[1-8]$/.test(String(paciente.quantidadeHabitualSessoes))?String(paciente.quantidadeHabitualSessoes):"",pagamento:"",titularId:"",observacao:""});
 const [f,setF]=useState(inicial);
 const lock=useRef(false),tentativa=useRef(null);
 const tits=titulares.filter(t=>t.pacienteId===paciente.id);
 function alterar(k,v){setF(s=>({...s,[k]:v}));setErro("")}
 async function salvar(e){
  e.preventDefault();if(lock.current)return;
  let dados;try{dados=prepararManual(paciente,tits,f,hoje())}catch(err){setErro(err.message);return}
  if(tentativa.current&&!mesmosDados(tentativa.current.dados,dados)){setErro("Há uma tentativa anterior não confirmada. Confira a lista de pagamentos antes de criar outro registro.");return}
  const iguais=registros.filter(r=>r.data===dados.data&&String(r.cpf||"").replace(/\D/g,"")===String(dados.cpf).replace(/\D/g,"")&&Number(String(r.valor).replace(/\./g,"").replace(",","."))===Number(dados.valor.replace(",",".")));
  if(!tentativa.current&&iguais.length&&!window.confirm("Já existe pagamento com o mesmo paciente, data e valor. Confirme apenas se este é outro recebimento."))return;
  if(!window.confirm("Registrar R$ "+dados.valor+" já recebidos em "+dados.data+"? Não será criada cobrança nem emitida nota."))return;
  lock.current=true;setOcupado(true);setErro("");
  if(!tentativa.current)tentativa.current={id:"manual_"+doc(collection(db,"pagamentos")).id,dados};
  const {id}=tentativa.current;
  try{
   await runTransaction(db,async tx=>{
    const ref=doc(db,"pagamentos",id),pacRef=doc(db,"pacientes",paciente.id);
    const reads=[tx.get(ref),tx.get(pacRef)];if(dados.titularId)reads.push(tx.get(doc(db,"titulares",dados.titularId)));
    const [existente,ps,ts]=await Promise.all(reads);
    if(!ps.exists()||(dados.titularId&&!ts?.exists()))throw Error("CADASTRO_ALTERADO");
    const atual=prepararManual({...ps.data(),id:ps.id},ts?[{...ts.data(),id:ts.id}]:[],f,hoje());
    if(!mesmosDados(atual,dados))throw Error("CADASTRO_ALTERADO");
    if(existente.exists()){if(!mesmosDados(existente.data(),dados))throw Error("PAGAMENTO_DIVERGENTE");return;}
    tx.set(ref,{...dados,criadoEm:serverTimestamp()});
   });
   setRegistros(prev=>prev.some(r=>r.id===id)?prev:[{...dados,id},...prev]);
   tentativa.current=null;setF(inicial());setAberto(false);showT("Pagamento manual registrado!");
  }catch{setErro("Não foi possível confirmar o registro. Confira a conexão; para tentar novamente, mantenha os mesmos dados. Não crie outro pagamento sem conferir o histórico.")}
  finally{lock.current=false;setOcupado(false)}
 }
 return <div style={{border:"1px solid #dbe8df",borderRadius:8,padding:12,marginBottom:14,fontFamily:"sans-serif"}}>
  {!aberto?<button type="button" style={btn} onClick={()=>{setF(inicial());setAberto(true)}}>+ Registrar pagamento manual</button>:<form onSubmit={salvar} style={{display:"grid",gap:10}}>
   <strong>Pagamento recebido fora da InfinityPay</strong>
   <div style={{fontSize:12,color:"#4a6a5a"}}>Registra um valor já recebido. Não envia cobrança nem emite nota fiscal.</div>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(135px,1fr))",gap:10}}>
    <label style={{fontSize:13}}>Data do pagamento<input required type="date" max={hoje()} value={f.data} onChange={e=>alterar("data",e.target.value)} style={field}/></label>
    <label style={{fontSize:13}}>Valor (R$)<input required inputMode="decimal" placeholder="200,00" value={f.valor} onChange={e=>alterar("valor",e.target.value)} style={field}/></label>
    <label style={{fontSize:13}}>Forma de pagamento<select required value={f.pagamento} onChange={e=>alterar("pagamento",e.target.value)} style={field}><option value="">Selecione...</option>{["Pix","Cartão de Débito","Cartão de Crédito","Dinheiro","Transferência bancária","Outro"].map(x=><option key={x}>{x}</option>)}</select></label>
    <label style={{fontSize:13}}>Sessões pagas<select required value={f.qtd} onChange={e=>alterar("qtd",e.target.value)} style={field}><option value="">Selecione...</option>{Array.from({length:8},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
   </div>
   <label style={{fontSize:13}}>Quem pagou?<select style={field} value={f.titularId} onChange={e=>alterar("titularId",e.target.value)}><option value="">O próprio paciente</option>{tits.map(t=><option key={t.id} value={t.id}>{t.nome}</option>)}</select></label>
   <label style={{fontSize:13}}>Observação (opcional)<textarea style={field} maxLength={300} rows={2} value={f.observacao} onChange={e=>alterar("observacao",e.target.value)} placeholder="Apenas informações financeiras."/></label>
   <div style={{fontSize:12,color:"#4a6a5a"}}>Fica pendente de nota fiscal. Não altera o saldo de sessões.</div>
   {erro&&<div role="alert" style={{fontSize:13,color:"#a33"}}>{erro}</div>}
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="submit" disabled={ocupado} style={btn}>{ocupado?"Salvando...":"Salvar pagamento"}</button><button type="button" disabled={ocupado||!!tentativa.current} style={{...btn,background:"#eef4ef",color:"#1a3a2a"}} onClick={()=>{setAberto(false);setErro("")}}>Cancelar</button></div>
  </form>}
 </div>
}
