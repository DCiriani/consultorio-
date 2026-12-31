import {useState,useRef} from "react";
import {doc,runTransaction} from "firebase/firestore";
import {db} from "./firebase";
import {permitePreencher,prepararQuantidade} from "./fiscal/quantidade.mjs";
import {revisarFila} from "./fiscal/fila.mjs";
import {pacienteDoPagamento,titularDoPagamento} from "./fiscal/endereco.mjs";
import {permiteExcluirManual} from "./fiscal/excluir-manual.mjs";
import {selecionaveis,selecionarVisiveis,montarRevisao} from "./fiscal/revisao.mjs";
import {RevisaoFiscal} from "./RevisaoFiscal";
import {ImportarRetornos} from "./ImportarRetornos";
import {idsBackup,restaurarBackup} from "./fiscal/backup.mjs";
import {candidatasAgenda,sugestaoAvulsa} from "./fiscal/sugestoes.mjs";
import {anosDisponiveis,erroPeriodo,filtrarPeriodo} from "./fiscal/periodo.mjs";
const money=n=>n===null?"Não informado":(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const labels={dados:"Dados básicos conferidos",revisar:"Dados pendentes",historico:"Conferir histórico",marcada:"Marcada como emitida"};
const card={background:"#fff",border:"1px solid #deeade",borderRadius:12,padding:16};
const campoData={padding:9,border:"1px solid #c8ddd0",borderRadius:8,background:"#fff",fontFamily:"inherit",width:"100%",boxSizing:"border-box",minHeight:38};
const meses=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const hojeBR=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).reduce((a,p)=>({...a,[p.type]:p.value}),{});
export function AbaFiscal({registros,pacientes,titulares,profissional,setRegistros,agenda=[],onEditarEndereco,onEditarTitular,onExcluirManual,excluindoManual}){
 const [filtro,setFiltro]=useState("pendentes");
 const [busca,setBusca]=useState("");
 const [sel,setSel]=useState([]);
 const [revisao,setRevisao]=useState(null);
 const [restauracao,setRestauracao]=useState(null);
 const [importando,setImportando]=useState(false);
 const [erroRevisao,setErroRevisao]=useState("");
 const [periodo,setPeriodo]=useState(()=>{const h=hojeBR();return {modo:"todos",ano:h.year,mes:h.month,inicio:"",fim:""}});
 function mudarPeriodo(p){setPeriodo(s=>({...s,...p}));setSel([])}
 function limparPeriodo(){const h=hojeBR();setPeriodo({modo:"todos",ano:h.year,mes:h.month,inicio:"",fim:""});setSel([])}
 function mesAtual(){const h=hojeBR();mudarPeriodo({modo:"mensal",ano:h.year,mes:h.month})}
 const [rascunhos,setRascunhos]=useState({});
 const [salvando,setSalvando]=useState({});
 const [avisos,setAvisos]=useState({});
 const locks=useRef(new Set());
 async function salvarQuantidade(id){
  if(locks.current.has(id))return;
  const matches=registros.filter(r=>r.id===id);
  const original=matches.length===1?matches[0]:null;
  const qtd=Number(rascunhos[id]);
  if(!permitePreencher(original)||!Number.isInteger(qtd)||qtd<1||qtd>8)return;
  if(!window.confirm("Salvar "+qtd+" sessão(ões) pagas neste pagamento de "+original.data+"? Isso altera o registro real do consultório, sem alterar o saldo de sessões ou emitir nota."))return;
  locks.current.add(id);
  setSalvando(s=>({...s,[id]:true}));
  setAvisos(s=>({...s,[id]:""}));
  try{
   await runTransaction(db,async tx=>{
    const ref=doc(db,"pagamentos",id);
    const snap=await tx.get(ref);
    if(!snap.exists())throw Error("PAGAMENTO_AUSENTE");
    tx.update(ref,prepararQuantidade(original,snap.data(),qtd));
   });
   setRegistros(prev=>prev.map(r=>r.id===id?{...r,quantidadeSessoes:qtd}:r));
   setAvisos(s=>({...s,[id]:"Salvo"}));
  }catch(e){
   setAvisos(s=>({...s,[id]:["PAGAMENTO_ALTERADO","PAGAMENTO_NAO_EDITAVEL","PAGAMENTO_AUSENTE"].includes(e?.message)?"Registro alterado. Atualize a página.":"Não foi possível salvar. Confira sua conexão e acesso."}));
  }finally{
   locks.current.delete(id);
   setSalvando(s=>({...s,[id]:false}));
  }
 }
 function editarEndereco(x){
  const rs=registros.filter(r=>r.id===x.id);
  const p=rs.length===1?pacienteDoPagamento(rs[0],pacientes):null;
  if(x.status==="marcada")return null;
  const t=rs.length===1?titularDoPagamento(rs[0],pacientes,titulares,pacienteDoPagamento):null;
  if(t&&onEditarTitular)return <button type="button" onClick={()=>{setSel([]);setRestauracao(null);onEditarTitular(t)}} style={{marginTop:5,border:"1px solid #c8ddd0",background:"#e8f4ec",color:"#1a4a2a",borderRadius:6,padding:"5px 8px",cursor:"pointer"}}>Editar endereço do titular</button>;
  if(!p||!onEditarEndereco)return null;
  return <button type="button" onClick={()=>{setSel([]);setRestauracao(null);onEditarEndereco(p)}} style={{marginTop:5,border:"1px solid #c8ddd0",background:"#e8f4ec",color:"#1a4a2a",borderRadius:6,padding:"5px 8px",cursor:"pointer"}}>Editar endereço</button>;
 }
 function botaoExcluirManual(x){
  const rs=registros.filter(r=>r.id===x.id),r=rs.length===1?rs[0]:null;
  if(!onExcluirManual||!permiteExcluirManual(r))return null;
  return <button type="button" disabled={!!excluindoManual} onClick={async()=>{if(await onExcluirManual(r)){setSel(s=>s.filter(id=>id!==r.id));setRestauracao(null);setErroRevisao("")}}} style={{marginTop:5,marginLeft:5,border:"1px solid #e8bcbc",background:"#fff",color:"#a33",borderRadius:6,padding:"5px 8px",cursor:"pointer"}}>{excluindoManual===r.id?"Excluindo...":"Excluir pagamento"}</button>;
 }
 function campoQuantidade(x){
  const matches=registros.filter(r=>r.id===x.id);
  const editavel=matches.length===1&&permitePreencher(matches[0]);
  return <div style={{minWidth:112}}>{editavel?<div style={{display:"flex",flexWrap:"wrap",gap:5}}>
   <select aria-label={"Quantidade paga em "+x.data+" de "+x.nome} value={rascunhos[x.id]||""} disabled={!!salvando[x.id]} onChange={e=>setRascunhos(s=>({...s,[x.id]:e.target.value}))} style={{padding:6,borderRadius:6,border:"1px solid #c8ddd0"}}><option value="">Informar</option>{Array.from({length:8},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select>
   <button disabled={!rascunhos[x.id]||!!salvando[x.id]} onClick={()=>salvarQuantidade(x.id)} style={{padding:"6px 9px",border:0,borderRadius:6,color:"#fff",background:!rascunhos[x.id]||salvando[x.id]?"#789185":"#2a7a4a",cursor:"pointer"}}>{salvando[x.id]?"Salvando...":"Salvar"}</button>
  </div>:x.qtd??"—"}{avisos[x.id]&&<div role="status" style={{fontSize:12,marginTop:4,color:avisos[x.id]==="Salvo"?"#236b42":"#a33"}}>{avisos[x.id]}</div>}</div>
 }

 const fila=revisarFila(registros,pacientes,titulares,profissional);
 const anos=[...new Set([...anosDisponiveis(fila),hojeBR().year,periodo.ano])].filter(Boolean).sort((a,b)=>b.localeCompare(a));
 const erroData=erroPeriodo(periodo);
 const filaPeriodo=filtrarPeriodo(fila,periodo);
 const q=busca.trim().toLowerCase();
 const vis=filaPeriodo.filter(x=>(filtro==="todos"||filtro==="pendentes"&&x.status!=="marcada"||x.status===filtro)&&(!q||x.nome.toLowerCase().includes(q)));
 const aptas=selecionaveis(vis);
 const aptasIds=new Set(aptas.map(x=>x.id));
 const escolhidas=aptas.filter(x=>sel.includes(x.id));
 const todas=aptas.length>0&&escolhidas.length===aptas.length;
 const tot=escolhidas.reduce((a,x)=>a+x.valor,0);
 const escolher=x=>setSel(s=>s.includes(x)?s.filter(y=>y!==x):[...s,x]);
 function abrirRevisao(){try{setRestauracao(null);setRevisao(montarRevisao(vis,escolhidas.map(x=>x.id),registros,pacientes,titulares));setErroRevisao("")}catch{setErroRevisao("A seleção mudou ou há dados incompletos. Confira novamente.")}}
 async function importar(e){
  const arq=e.target.files?.[0];e.target.value="";if(!arq||importando)return;
  setImportando(true);setErroRevisao("");
  try{
   if(arq.size>1024*1024)throw Error("ARQUIVO_INVALIDO");
   const b=JSON.parse(await arq.text()),ids=idsBackup(b);
   const itens=montarRevisao(fila,ids,registros,pacientes,titulares);
   const h=hojeBR(),hoje=h.year+"-"+h.month+"-"+h.day;
   const recuperado=await restaurarBackup(b,itens,hoje);
   setRestauracao({dados:recuperado.dados,confirmadas:recuperado.confirmadas});
   setRevisao(recuperado.itens);
  }catch(err){setErroRevisao(err?.message==="REGISTROS_DIVERGENTES"||err?.message==="SELECAO_ALTERADA"?"Backup não restaurado: pagamento ou cadastro mudou, está fora do profissional selecionado ou não está mais apto. Selecione Todos e confira os dados.":"Não foi possível restaurar. O arquivo pode estar inválido ou os registros podem ter mudado. Nenhuma revisão foi alterada.")}
  finally{setImportando(false)}
 }
 if(revisao){const h=hojeBR(),hoje=h.year+"-"+h.month+"-"+h.day;const itens=revisao.map(x=>{const candidatas=candidatasAgenda(x,agenda,pacientes,hoje);return {...x,candidatas,sugestao:sugestaoAvulsa(x,candidatas,registros,pacientes)}});return <RevisaoFiscal itens={itens} hoje={hoje} restauracao={restauracao} onVoltar={()=>{setRevisao(null);setRestauracao(null)}}/>;}
 return <section style={{fontFamily:"sans-serif",color:"#1a3a2a",display:"grid",gap:14}}>
 <header><h2 style={{margin:"0 0 6px"}}>Ciriani Fiscal</h2><div style={{fontSize:13}}>Revisão de pagamentos. Emissão bloqueada nesta versão.</div></header>
 <ImportarRetornos registros={registros} pacientes={pacientes} titulares={titulares} setRegistros={setRegistros}/>
 <div style={card}><strong>Restaurar revisões salvas</strong><p style={{fontSize:13,margin:"6px 0"}}>Selecione Todos os profissionais e escolha o backup JSON. A leitura é local; o arquivo não é enviado. A restauração só acontece se todos os registros e os dados conferirem.</p><input type="file" aria-label="Restaurar revisões salvas" accept=".json,application/json" disabled={importando} onChange={importar}/>{importando&&<div role="status">Conferindo backup...</div>}{erroRevisao&&<p role="status" style={{color:"#a33"}}>{erroRevisao}</p>}</div>
 <div style={card}>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10,marginBottom:12}}>
 <strong>Data do pagamento</strong><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" onClick={mesAtual} style={{background:"#e5f2e9",border:"1px solid #c8ddd0",borderRadius:7,padding:"7px 10px",cursor:"pointer",color:"#1a3a2a"}}>Este mês</button><button type="button" onClick={limparPeriodo} style={{background:"#fff",border:"1px solid #c8ddd0",borderRadius:7,padding:"7px 10px",cursor:"pointer",color:"#1a3a2a"}}>Limpar período</button></div></div>
 <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end"}}>
 <label style={{flex:"1 1 170px",fontSize:12}}>Período<select style={campoData} value={periodo.modo} onChange={e=>mudarPeriodo({modo:e.target.value})}><option value="todos">Todas as datas</option><option value="mensal">Mês e ano</option><option value="intervalo">Intervalo personalizado</option></select></label>
 {periodo.modo==="mensal"&&<><label style={{flex:"1 1 135px",fontSize:12}}>Mês<select style={campoData} value={periodo.mes} onChange={e=>mudarPeriodo({mes:e.target.value})}><option value="todos">Todos os meses</option>{meses.map((m,i)=><option key={m} value={String(i+1).padStart(2,"0")}>{m}</option>)}</select></label><label style={{flex:"1 1 115px",fontSize:12}}>Ano<select style={campoData} value={periodo.ano} onChange={e=>mudarPeriodo({ano:e.target.value})}>{anos.map(a=><option key={a} value={a}>{a}</option>)}</select></label></>}
 {periodo.modo==="intervalo"&&<><label style={{flex:"1 1 150px",fontSize:12}}>Data inicial<input type="date" style={campoData} value={periodo.inicio} onChange={e=>mudarPeriodo({inicio:e.target.value})}/></label><label style={{flex:"1 1 150px",fontSize:12}}>Data final<input type="date" style={campoData} value={periodo.fim} onChange={e=>mudarPeriodo({fim:e.target.value})}/></label></>}
 </div>
 {erroData&&<p role="status" style={{color:"#a33",fontSize:13,marginBottom:0}}>{erroData}</p>}
 <div style={{fontSize:12,marginTop:10,color:"#4a6a5a"}}>Os totais abaixo consideram o período e o profissional selecionado. A data do pagamento não define a competência fiscal.</div>
 </div>
 <div style={{display:"flex",flexWrap:"wrap",gap:10}}>
 {Object.entries(labels).map(([k,l])=><div key={k} style={{...card,flex:"1 1 140px"}}><div style={{fontSize:12}}>{l}</div><strong style={{fontSize:24}}>{filaPeriodo.filter(x=>x.status===k).length}</strong></div>)}
 </div>
 <div style={card}><strong>Antes de emitir</strong><p style={{fontSize:13,marginBottom:0}}>Informe as sessões pagas quando estiverem em branco e clique em Salvar para atualizar o pagamento real. A quantidade paga não comprova sessões realizadas. Competência, modalidade, regras contábeis e histórico fiscal precisam ser conferidos. A marcação manual não comprova autorização da SEFIN.</p></div>
 <div style={card}><div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:14}}>
 <input aria-label="Buscar paciente" placeholder="Buscar paciente" value={busca} onChange={e=>{setBusca(e.target.value);setSel([])}} style={{padding:9,border:"1px solid #c8ddd0",borderRadius:8,flex:"1 1 160px"}}/>
 <select aria-label="Filtrar situação" value={filtro} onChange={e=>{setFiltro(e.target.value);setSel([])}} style={{padding:9,border:"1px solid #c8ddd0",borderRadius:8}}><option value="pendentes">Pendentes e histórico</option><option value="todos">Todos</option>{Object.entries(labels).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
 </div>
 <div style={{fontSize:13,marginBottom:10,color:"#4a6a5a"}}><strong>{vis.length}</strong> pagamento(s) exibido(s) · Total com valores válidos: <strong>{money(vis.reduce((a,x)=>a+(x.valor??0),0))}</strong> · Mais recentes primeiro</div>
 <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:10}}><label style={{fontSize:13}}><input type="checkbox" checked={todas} disabled={!aptas.length} onChange={e=>setSel(e.target.checked?selecionarVisiveis(vis):[])}/> Selecionar todos os pagamentos aptos deste filtro ({aptas.length})</label><button type="button" onClick={()=>setSel([])} disabled={!sel.length} style={{border:"1px solid #c8ddd0",background:"#fff",borderRadius:7,padding:"6px 9px",cursor:"pointer"}}>Limpar seleção</button></div>
 <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Revisar","Paciente / tomador","Pagamento","Sessões pagas","Situação"].map(h=><th key={h} style={{textAlign:"left",padding:9,borderBottom:"1px solid #deeade"}}>{h}</th>)}</tr></thead><tbody>
 {vis.map((x,i)=><tr key={x.id+":"+i}><td style={{padding:9}}><input type="checkbox" aria-label={"Selecionar "+x.nome} checked={aptasIds.has(x.id)&&sel.includes(x.id)} disabled={!aptasIds.has(x.id)} onChange={()=>escolher(x.id)}/></td><td style={{padding:9}}><strong>{x.nome}</strong><div style={{fontSize:12}}>Tomador: {x.tomador||"Não confirmado"}</div>{editarEndereco(x)}{botaoExcluirManual(x)}</td><td style={{padding:9,whiteSpace:"nowrap"}}>{x.data}<br/>{money(x.valor)}</td><td style={{padding:9}}>{campoQuantidade(x)}</td><td style={{padding:9}}><strong>{labels[x.status]}</strong>{x.problemas.map((p,j)=><div key={j} style={{fontSize:12}}>{p}</div>)}</td></tr>)}
 </tbody></table></div>{!vis.length&&!erroData&&<p>Nenhum pagamento neste filtro.</p>}
 <div style={{marginTop:16,paddingTop:12,borderTop:"1px solid #deeade",display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:10}}><span>Selecionados para revisão: {escolhidas.length} · <strong>{money(tot)}</strong></span><button type="button" disabled={!escolhidas.length} onClick={abrirRevisao} style={{padding:"10px 14px",border:0,borderRadius:8,background:escolhidas.length?"#2a7a4a":"#dce6df",color:escolhidas.length?"#fff":"#4a6a5a"}}>Revisar notas selecionadas</button></div>
 {erroRevisao&&<p role="status" style={{color:"#a33"}}>{erroRevisao}</p>}
 </div></section>
}
