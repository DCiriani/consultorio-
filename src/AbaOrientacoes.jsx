// ============================================================================
//  AbaOrientacoes.jsx
//  Espaço Ciriani | Aba "Orientação" — todos os pedidos pagos, de todos os
//  pacientes, num lugar só (texto, áudio ou vídeo)
// ----------------------------------------------------------------------------
//  Uso no App.jsx, como mais um item do menu lateral:
//    <AbaOrientacoes pacientes={pacientes} onAbrirFicha={(paciente)=>{...}}/>
//
//  onAbrirFicha recebe o objeto do paciente e deve abrir a ficha dele já na
//  aba Diário (mesmo padrão do "Abrir prontuário" da agenda).
// ============================================================================

import { useState, useEffect, useCallback } from "react";
import { collection, query, where, orderBy, getDocs } from "firebase/firestore";
import { db } from "./firebase";

const ICONE_FORMATO = { texto: "💬", audio: "🎙️", video: "📞" };
const NOME_FORMATO = { texto: "Texto", audio: "Áudio", video: "Vídeo/Áudio (chamada)" };

export function AbaOrientacoes({ pacientes, onAbrirFicha }) {
  const [pedidos, setPedidos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [filtro, setFiltro] = useState("pendentes"); // "pendentes" | "todas"

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const q = query(
        collection(db, "diarios"),
        where("visibilidade", "==", "orientacao"),
        where("statusPagamento", "==", "pago"),
        orderBy("criadoEm", "desc")
      );
      const snap = await getDocs(q);
      const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

      // busca a conversa de cada uma, pra saber se já foi respondida
      await Promise.all(
        lista.map(async (p) => {
          if (p.formatoResposta === "video") return; // vídeo usa chamadaRealizada, não mensagens
          const msgsSnap = await getDocs(
            query(collection(db, "diarios", p.id, "mensagens"), orderBy("criadoEm", "asc"))
          );
          p.mensagens = msgsSnap.docs.map((m) => ({ id: m.id, ...m.data() }));
        })
      );

      setPedidos(lista);
    } catch (e) {
      console.error(e);
      setErro(e.message || "Erro ao carregar orientações.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  function statusDe(p) {
    if (p.formatoResposta === "video") {
      return p.chamadaRealizada
        ? { label: "✅ Chamada realizada", cor: "#3E5433", pendente: false }
        : { label: "🕓 Aguardando agendar", cor: "#8A6116", pendente: true };
    }
    const n = (p.mensagens || []).length;
    if (n === 0) return { label: "🕓 Aguardando sua resposta", cor: "#B3261E", pendente: true };
    if (n === 1) return { label: "✅ Você respondeu — aguardando réplica", cor: "#3E5433", pendente: false };
    if (n === 2) return { label: "🕓 Ela respondeu — aguardando resposta final", cor: "#B3261E", pendente: true };
    return { label: "✅ Conversa encerrada", cor: "#888", pendente: false };
  }

  const listaFiltrada = filtro === "pendentes" ? pedidos.filter((p) => statusDe(p).pendente) : pedidos;

  return (
    <div style={estilos.container}>
      <div style={estilos.cabecalho}>
        <div style={estilos.abasFiltro}>
          <button
            onClick={() => setFiltro("pendentes")}
            style={filtro === "pendentes" ? estilos.filtroAtivo : estilos.filtro}
          >
            Aguardando você {pedidos.filter((p) => statusDe(p).pendente).length > 0 && `(${pedidos.filter((p) => statusDe(p).pendente).length})`}
          </button>
          <button onClick={() => setFiltro("todas")} style={filtro === "todas" ? estilos.filtroAtivo : estilos.filtro}>
            Todas ({pedidos.length})
          </button>
        </div>
      </div>

      {carregando && <p>Carregando orientações...</p>}
      {!carregando && erro && <p style={{ color: "#B3261E" }}>Não consegui carregar: {erro}</p>}
      {!carregando && !erro && listaFiltrada.length === 0 && (
        <p style={{ color: "#888" }}>
          {filtro === "pendentes" ? "Nenhuma orientação aguardando você no momento." : "Nenhuma orientação paga ainda."}
        </p>
      )}

      {!carregando &&
        listaFiltrada.map((p) => {
          const status = statusDe(p);
          const paciente = pacientes.find((x) => x.id === p.pacienteId);
          return (
            <div key={p.id} style={{ ...estilos.item, borderLeftColor: status.pendente ? "#B3261E" : "#6F8F5E" }}>
              <div style={estilos.itemTopo}>
                <div>
                  <span style={{ fontSize: 15, fontWeight: 700, color: "#1a3a2a", fontFamily: "sans-serif" }}>
                    {ICONE_FORMATO[p.formatoResposta] || "💬"} {p.pacienteNome}
                  </span>
                  <div style={{ fontSize: 12, color: "#5a7a6a", fontFamily: "sans-serif", marginTop: 2 }}>
                    {NOME_FORMATO[p.formatoResposta] || p.formatoResposta} ·{" "}
                    {p.criadoEm?.toDate ? p.criadoEm.toDate().toLocaleString("pt-BR") : ""}
                  </div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: status.cor, whiteSpace: "nowrap" }}>
                  {status.label}
                </span>
              </div>

              {p.tipo === "texto" && p.conteudo && (
                <p style={estilos.previa}>{p.conteudo.slice(0, 160)}{p.conteudo.length > 160 ? "..." : ""}</p>
              )}
              {p.tipo === "audio" && <p style={estilos.previa}>(pergunta em áudio)</p>}

              <button
                onClick={() => paciente && onAbrirFicha(paciente)}
                disabled={!paciente}
                style={estilos.botaoAbrir}
              >
                {paciente ? "Abrir na ficha →" : "Paciente não encontrado"}
              </button>
            </div>
          );
        })}
    </div>
  );
}

const estilos = {
  container: { padding: "4px 0" },
  cabecalho: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 },
  abasFiltro: { display: "flex", gap: 8 },
  filtro: { padding: "8px 14px", borderRadius: 8, border: "1px solid #DDD", background: "#FFF", cursor: "pointer", fontSize: 13, color: "#666", fontFamily: "sans-serif" },
  filtroAtivo: { padding: "8px 14px", borderRadius: 8, border: "1px solid #2a7a4a", background: "#2a7a4a", color: "#FFF", cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: "sans-serif" },
  item: { border: "1px solid #EEE", borderLeft: "4px solid #6F8F5E", borderRadius: 8, padding: 14, marginBottom: 10, background: "#fff" },
  itemTopo: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" },
  previa: { fontSize: 13, color: "#444", fontFamily: "sans-serif", marginTop: 8, marginBottom: 8, lineHeight: 1.4 },
  botaoAbrir: { padding: "7px 14px", borderRadius: 7, border: "1px solid #c8ddd0", background: "#f7faf8", color: "#1a4a2a", cursor: "pointer", fontSize: 12, fontFamily: "sans-serif", fontWeight: 600, marginTop: 4 },
};
