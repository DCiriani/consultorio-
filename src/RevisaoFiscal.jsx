import {useState} from "react";
import {montarLote} from "./fiscal/lote-local.mjs";
import {criarBackup} from "./fiscal/backup.mjs";
import {camposAssistidos} from "./fiscal/assistido.mjs";
import {aplicarCompetencia} from "./fiscal/sugestoes.mjs";
import {descricaoRascunho,pendenciasRascunho,resumoAgenda} from "./fiscal/revisao-simples.mjs";
import {datasPrevistas,rascunhosDatasPagamento,datasConferidas} from "./fiscal/datas-sessoes.mjs";
const money=n=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const br=v=>v?v.split("-").reverse().join("/"):"—";
const field={display:"block",padding:"9px",border:"1px solid #c8ddd0",borderRadius:7,width:"100%",boxSizing:"border-box",marginTop:4};
const btn={background:"#2a7a4a",color:"#fff",border:0,borderRadius:7,padding:"10px 14px",cursor:"pointer"};
export function RevisaoFiscal({itens,hoje,onVoltar,restauracao=null}){
 const [idx,setIdx]=useState(0);
 const [dados,setDados]=useState(()=>restauracao?.dados||rascunhosDatasPagamento(itens));
 const [confirmadas,setConfirmadas]=useState(()=>restauracao?.confirmadas||{});
 const [salvandoBackup,setSalvandoBackup]=useState(false);
 const [lote,setLote]=useState("");
 const [msgLote,setMsgLote]=useState("");
 const [feedback,setFeedback]=useState("");
 const atual=itens[idx],d=dados[atual.id]||{};
 const datas=datasPrevistas(atual);
 const erros=[...new Set([...pendenciasRascunho(atual,d,hoje),...datasConferidas(atual,d,hoje)])],descricao=descricaoRascunho(atual,d,hoje);
 const agendaInfo=resumoAgenda(atual);
 function alterar(p){setDados(s=>({...s,[atual.id]:{...s[atual.id],...p}}));setConfirmadas(s=>({...s,[atual.id]:false}))}
 function aplicar(){try{const res=aplicarCompetencia(itens,dados,lote,hoje);setDados(res.dados);setConfirmadas(s=>({...s,...Object.fromEntries(res.alterados.map(id=>[id,false]))}));setMsgLote("Competência preenchida em "+res.alterados.length+" nota(s). Datas já informadas foram mantidas.")}catch{setMsgLote("Informe uma competência válida, não futura.")}}
 const completas=itens.filter(x=>confirmadas[x.id]&&pendenciasRascunho(x,dados[x.id]||{},hoje).length===0&&datasConferidas(x,dados[x.id]||{},hoje).length===0).length;
 async function baixarBackup(){
  setSalvandoBackup(true);try{
   const b=await criarBackup(itens,dados,confirmadas,hoje);
   const url=URL.createObjectURL(new Blob([JSON.stringify(b,null,2)],{type:"application/json"}));
   const link=document.createElement("a");link.href=url;link.download="Ciriani-revisoes.json";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   setFeedback("Backup de "+b.revisoes.length+" revisões solicitado.");
  }catch{setFeedback("Não foi possível gerar o backup. Mantenha a página aberta.")}finally{setSalvandoBackup(false)}
 }
 function exportarLote(){
  try{
   const teste=itens.filter(x=>x.valor===100&&x.id.startsWith("infinitepay_"));
   const excluir=teste.length?window.confirm("Excluir "+teste.length+" pagamento(s) de R$ 1,00 da InfinityPay deste arquivo? Confirme apenas se são testes. Cancelar mantém todos no arquivo."):false;
   if(!window.confirm("Salvar os dados fiscais dos tomadores neste computador? Guarde o arquivo em local privado. Não envia notas nem dados para a internet."))return;
   const b=montarLote(itens,dados,confirmadas,hoje,excluir);
   const url=URL.createObjectURL(new Blob([JSON.stringify(b,null,2)],{type:"application/json"}));
   const a=document.createElement("a");a.href=url;a.download="Ciriani-lote-fiscal.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   setFeedback("Arquivo local solicitado: "+b.notas.length+" notas, "+money(b.totalCentavos)+". Nenhuma emissão realizada.");
  }catch(e){setFeedback(e.message||"Não foi possível exportar o lote.")}
 }
 const t=atual.tomador;
 const campos=camposAssistidos(atual,d,descricao);
 async function copiarCampo(nome,valor){try{await navigator.clipboard.writeText(valor);setFeedback(nome+" copiado.")}catch{setFeedback("Não foi possível copiar. Selecione o texto manualmente.")}}
 return <section style={{background:"#fff",border:"1px solid #deeade",padding:16,borderRadius:12,display:"grid",gap:14,fontFamily:"sans-serif",color:"#1a3a2a"}}>
 <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><div><h2 style={{margin:"0 0 6px"}}>Revisar notas</h2><div>{completas} de {itens.length} revisadas · {money(itens.reduce((a,x)=>a+x.valor,0))}</div></div><button style={{...btn,background:"#537568"}} onClick={()=>{if(window.confirm("Voltar à lista? A revisão temporária será descartada."))onVoltar()}}>Voltar à lista</button></div>
 {restauracao&&<div role="status" style={{background:"#e5f2e9",padding:12,borderRadius:8}}>Backup restaurado: {itens.length} revisões recuperadas após conferência dos registros. Nenhuma emissão realizada.</div>}
 <div><button style={btn} disabled={!completas||salvandoBackup} onClick={baixarBackup}>{salvandoBackup?"Preparando...":"Baixar backup das revisões ("+completas+")"}</button><div role="status" style={{fontSize:12,marginTop:4}}>{feedback}</div></div>
 <div style={{background:"#f4f8f4",padding:12,borderRadius:8}}><strong>Competência em lote (opcional)</strong><div style={{fontSize:12,margin:"5px 0"}}>Use apenas se a mesma competência fiscal for correta para estas notas. A data do pagamento não é usada como regra automática.</div><div style={{display:"flex",gap:8,alignItems:"end",flexWrap:"wrap"}}><label style={{flex:"1 1 180px",fontSize:13}}>Competência<input type="date" max={hoje} style={field} value={lote} onChange={e=>setLote(e.target.value)}/></label><button style={{...btn,opacity:lote?1:.5}} disabled={!lote} onClick={aplicar}>Preencher competências em branco</button></div>{msgLote&&<div role="status" style={{fontSize:12,marginTop:6}}>{msgLote}</div>}</div>
 <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{itens.map((x,i)=><button type="button" key={x.id} onClick={()=>setIdx(i)} aria-label={"Revisar pagamento "+(i+1)} aria-current={idx===i?"step":undefined} style={{...btn,background:idx===i?"#1a3a2a":confirmadas[x.id]?"#2a7a4a":"#e5f2e9",color:idx===i||confirmadas[x.id]?"#fff":"#1a3a2a"}}>{i+1}{confirmadas[x.id]?" ✓":""}</button>)}</div>
 <div style={{padding:12,background:"#f4f8f4",borderRadius:8}}><strong>{atual.nome}</strong><div>Pagamento: {atual.data} · {money(atual.valor)} · {atual.qtd} {atual.qtd===1?"sessão paga":"sessões pagas"}</div><div>Profissional: {atual.profissional==="diego"?"Diego":"Rhania"}</div></div>
 <div><strong>Tomador da nota</strong><p style={{margin:"6px 0",fontSize:13}}>{t.nome} · CPF: {t.cpf}<br/>{t.logradouro}, {t.numero}{t.complemento?", "+t.complemento:""} · {t.bairro}<br/>{t.cidade}/{t.estado} · CEP {t.cep}</p></div>
 <div style={{display:"flex",flexWrap:"wrap",gap:12}}>
 <label style={{flex:"1 1 150px",fontSize:13}}>Competência fiscal<input type="date" max={hoje} value={d.competencia||""} style={field} onChange={e=>alterar({competencia:e.target.value})}/></label>
 {atual.qtd===1&&<div style={{flex:"1 1 150px",fontSize:13}}>Data da sessão avulsa<div style={{...field,background:"#f4f8f4"}}>{br(datas[0])} <span style={{fontSize:12,color:"#4a6a5a"}}>· data do pagamento</span></div></div>}
 </div>
 {atual.qtd>1&&<div style={{background:"#f4f8f4",border:"1px solid #deeade",borderRadius:8,padding:12}}><strong>Datas previstas das sessões</strong><div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>{datas.map((dt,i)=><div key={dt} style={{background:"#fff",border:"1px solid #deeade",borderRadius:7,padding:"7px 10px",fontSize:13}}><strong>{i+1}ª · {br(dt)}</strong>{dt>hoje&&<div style={{fontSize:11,color:"#864719"}}>Futura</div>}</div>)}</div><div style={{fontSize:12,color:"#4a6a5a",marginTop:8}}>Primeira sessão na data do pagamento; demais a cada 7 dias. Previsão, não registro de comparecimento.</div></div>}
 <div style={{fontSize:13,color:"#4a6a5a"}}><strong>Quantidade:</strong> {atual.qtd} {atual.qtd===1?"sessão":"sessões"} do pagamento, preenchida automaticamente. <strong>Modelo de teste:</strong> presencial (não altera a modalidade real).</div>
 {agendaInfo.temOnline&&<div role="status" style={{fontSize:12,color:"#864719"}}>Há atendimentos online no histórico da agenda. O tratamento fiscal precisa ser confirmado antes de emitir; não serão convertidos em presenciais.</div>}
 {atual.candidatas?.length>0&&<details style={{fontSize:13}}><summary style={{cursor:"pointer"}}>Consultar agenda (opcional)</summary><div style={{maxHeight:160,overflowY:"auto",marginTop:6}}>{atual.candidatas.map(s=><div key={s.id} style={{padding:"4px 0"}}>{br(s.data)} {s.horario} · {s.modalidade==="online"?"Online":"Presencial"}</div>)}</div><div style={{fontSize:12}}>Comparecimentos registrados, sem vínculo confirmado com este pagamento.</div></details>}
 <div><strong>Descrição prevista (rascunho)</strong><p style={{margin:"6px 0",fontSize:13}}>{descricao||"Confira a quantidade do pagamento."}</p></div>
 <details style={{border:"1px solid #c8ddd0",borderRadius:8,padding:12}}><summary style={{cursor:"pointer",fontWeight:700}}>Emissão assistida no portal oficial</summary>
 <p style={{fontSize:13}}>Copie os dados para o emissor. Confira competência, serviço efetivamente prestado, tomador, tratamento fiscal e histórico no portal antes de emitir. Esta função não transmite nem marca notas como emitidas.</p>
 <a href="https://www.nfse.gov.br/EmissorNacional/Dashboard" target="_blank" rel="noopener noreferrer" style={{...btn,display:"inline-block",textDecoration:"none",marginBottom:10}}>Abrir Emissor Nacional</a>
 <div style={{display:"grid",gap:6}}>{campos.map(([nome,valor])=><div key={nome} style={{display:"flex",gap:8,alignItems:"center",justifyContent:"space-between",borderTop:"1px solid #edf1ed",padding:"6px 0"}}><div style={{minWidth:0,overflowWrap:"anywhere",fontSize:13}}><strong>{nome}</strong><br/>{valor||"Não informado"}</div><button type="button" style={{...btn,padding:"6px 10px",opacity:valor?1:.5}} disabled={!valor} onClick={()=>copiarCampo(nome,valor)}>Copiar</button></div>)}</div>
 <div role="status" style={{fontSize:12,marginTop:6}}>{feedback}</div></details>
 {erros.length>0&&<div role="status" style={{fontSize:13,color:"#864719"}}>{erros.map((e,i)=><div key={i}>{e}</div>)}</div>}
 <p style={{fontSize:12,margin:0}}>Ao confirmar, você revisa os dados do pagamento, do tomador e da descrição prevista. Isso não confirma sessões realizadas nem a inexistência de nota anterior. Essas verificações e as regras fiscais continuam pendentes para a emissão real.</p>
 <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><button style={btn} disabled={idx===0} onClick={()=>setIdx(i=>i-1)}>Anterior</button><button style={{...btn,opacity:erros.length?.5:1}} disabled={!!erros.length} onClick={()=>{setConfirmadas(s=>({...s,[atual.id]:true}));if(idx<itens.length-1)setIdx(i=>i+1)}}>{confirmadas[atual.id]?"Revisada":"Confirmar revisão"}</button><button style={btn} disabled={idx===itens.length-1} onClick={()=>setIdx(i=>i+1)}>Próxima</button></div>
 {completas===itens.length&&<div style={{background:"#e5f2e9",padding:12,borderRadius:8}}>Todas as revisões temporárias concluídas. Nenhuma nota emitida nem informação fiscal gravada.</div>}
 <button style={btn} disabled={completas!==itens.length} onClick={exportarLote}>Preparar lote para motor fiscal local ({completas})</button><div role="status" style={{fontSize:13}}>{feedback}</div>
 <button disabled style={{...btn,background:"#dce6df",color:"#4a6a5a",cursor:"not-allowed"}}>Emitir notas (bloqueado)</button>
 <div style={{fontSize:12}}>Rascunho temporário, sem autorização ou gravação. A quantidade paga não comprova a realização. O modelo presencial é apenas a referência de homologação; a modalidade e o tratamento fiscal reais continuam pendentes.</div>
 </section>
}
