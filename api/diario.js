// ============================================================================
//  api/diario.js
//  Espaço Ciriani | Diário do Paciente — endpoint único
// ----------------------------------------------------------------------------
//  Consolida vários endpoints num arquivo só, pra caber no limite de 12
//  Serverless Functions do plano Hobby da Vercel.
//
//  GET  /api/diario?acao=token&token=X          -> valida o link, devolve paciente
//  GET  /api/diario?acao=listar&token=X          -> histórico do paciente (com conversa)
//  GET  /api/diario?acao=manifest&token=X        -> manifest.json pra instalar
//  GET  /api/diario?acao=statusPagamento&id=X    -> paciente confere se já pagou
//  POST /api/diario  { acao:"salvar", ... }              -> anotação privada/visível
//  POST /api/diario  { acao:"iniciarPagamento", ... }    -> triagem + link InfinityPay
//  POST /api/diario  { acao:"webhookPagamento", ... }    -> InfinityPay confirma pagamento
//  POST /api/diario  { acao:"enviarReplica", ... }       -> paciente responde a orientação
//
//  Conversa de uma orientação paga (subcoleção diarios/{id}/mensagens):
//  pergunta original (campo raiz do doc) -> resposta do psicólogo (direto no
//  Firestore, client SDK autenticado, em AbaDiario.jsx) -> réplica do
//  paciente (aqui, via enviarReplica) -> resposta final do psicólogo.
//  Depois de 3 mensagens na subcoleção, a conversa está encerrada.
// ============================================================================

const admin = require("firebase-admin");
const crypto = require("crypto");

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
      clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, "\n"),
    }),
    storageBucket: `${process.env.FIREBASE_ADMIN_PROJECT_ID}.firebasestorage.app`,
  });
}

const db = admin.firestore();
const bucket = admin.storage().bucket();

// handle InfinityPay do consultório — não é segredo, é só o @ público da conta
const INFINITEPAY_HANDLE = "espacociriani";

// preços em centavos, por formato de resposta da orientação
const PRECOS_ORIENTACAO = {
  texto: 3000, // R$ 30,00
  audio: 5000, // R$ 50,00
  video: 12000, // R$ 120,00 (chamada de 30 min)
};

const DESCRICAO_FORMATO = {
  texto: "Orientação por texto",
  audio: "Orientação por áudio",
  video: "Orientação por videochamada (30 min)",
};

// precisa bater com a URL real de produção pra InfinityPay redirecionar certo
const BASE_URL = "https://app.psicologodiegociriani.com.br";

// ---------------------------------------------------------------------------
//  Triagem de risco — P4 Screener simplificado (3 perguntas)
//  respostas: [indexP1, indexP2, indexP3]
//  P1: 0=Não, 1=Às vezes, 2=Sim com frequência
//  P2: 0=Não, 1=Sim (tem plano)
//  P3: 0=Sim tenho isso claro, 1=Não sei/não tenho certeza (não entra no corte)
// ---------------------------------------------------------------------------
function avaliarRisco(respostas) {
  if (!Array.isArray(respostas) || respostas.length !== 3) return true; // fail-safe: trata como risco
  const [p1, p2] = respostas;
  return p1 === 2 || p2 === 1;
}

// ---------------------------------------------------------------------------
//  Notificação push pro terapeuta (mesmo padrão de avaliacao-submit.js)
// ---------------------------------------------------------------------------
async function notificarPush(titulo, corpo, dataExtra) {
  const tokensSnap = await db.collection("tokens").get();
  const tokens = tokensSnap.docs.map((d) => d.id).filter(Boolean);
  console.log(`notificarPush: ${tokens.length} token(s) encontrado(s) na coleção "tokens"`);
  if (!tokens.length) {
    console.log("notificarPush: nenhum token cadastrado, nada a enviar");
    return;
  }

  const resposta = await admin.messaging().sendEachForMulticast({
    tokens,
    notification: { title: titulo, body: corpo },
    data: dataExtra || {},
    // prioridade alta: sem isso, o Android pode segurar a notificação por
    // minutos (às vezes até 10+) por economia de bateria, quando o celular
    // está parado. Isso instrui o sistema a entregar imediatamente.
    android: { priority: "high" },
    webpush: { headers: { Urgency: "high" } },
  });

  console.log(
    `notificarPush: ${resposta.successCount} enviado(s) com sucesso, ${resposta.failureCount} falha(s)`
  );

  resposta.responses.forEach((r, i) => {
    if (!r.success) {
      console.log(`notificarPush: falha no token ${tokens[i].slice(0, 12)}... -> ${r.error?.code} ${r.error?.message}`);
    }
  });

  // limpa tokens mortos (aparelho desinstalou o app, trocou de navegador,
  // etc.) pra não acumular lixo e nem tentar mandar pra eles de novo
  const paraApagar = new Set();
  resposta.responses.forEach((r, i) => {
    if (!r.success && r.error?.code === "messaging/registration-token-not-registered") {
      paraApagar.add(tokens[i]);
    }
  });

  if (paraApagar.size) {
    await Promise.all([...paraApagar].map((t) => db.collection("tokens").doc(t).delete()));
    console.log(`notificarPush: ${paraApagar.size} token(s) morto(s) removido(s) da coleção`);
  }
}

// ---------------------------------------------------------------------------
//  Notificação interna (aba "Notificações" do painel) — fica registrada no
//  Firestore independente do push funcionar ou não. Mesmo padrão pode ser
//  reaproveitado em outros módulos (cadastro, avaliações, contrato):
//  db.collection("notificacoes").add({ tipo, titulo, mensagem, pacienteId,
//  pacienteNome, lida: false, criadoEm, dados })
// ---------------------------------------------------------------------------
async function registrarNotificacao({ tipo, titulo, mensagem, pacienteId, pacienteNome, dados }) {
  await db.collection("notificacoes").add({
    tipo,
    titulo,
    mensagem,
    pacienteId: pacienteId || null,
    pacienteNome: pacienteNome || null,
    lida: false,
    criadoEm: admin.firestore.FieldValue.serverTimestamp(),
    dados: dados || {},
  });
}

// ---------------------------------------------------------------------------
//  PIN de acesso — camada extra de proteção além do link em si. Sem isso,
//  qualquer pessoa com acesso físico ao aparelho (ou ao link salvo) via
//  tudo sem nada mais. Com o PIN, o link sozinho não basta.
// ---------------------------------------------------------------------------
const MAX_TENTATIVAS_PIN = 5;
const BLOQUEIO_PIN_MS = 5 * 60 * 1000; // 5 minutos

function hashPin(pin, salt) {
  return crypto.createHash("sha256").update(`${salt}:${pin}`).digest("hex");
}

function pinValido(pin) {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

// ---------------------------------------------------------------------------
//  AÇÃO: temPin — o paciente já configurou um PIN antes, ou é a 1ª vez?
// ---------------------------------------------------------------------------
async function acaoTemPin(req, res) {
  const { token } = req.query;
  if (!token) return res.status(400).json({ erro: "Token ausente" });

  const doc = await db.collection("diarioTokens").doc(String(token)).get();
  if (!doc.exists) return res.status(404).json({ erro: "Link inválido" });

  return res.status(200).json({ temPin: !!doc.data().pinHash });
}

// ---------------------------------------------------------------------------
//  AÇÃO: definirPin — 1ª configuração (só funciona se ainda não tiver PIN)
// ---------------------------------------------------------------------------
async function acaoDefinirPin(req, res) {
  const { token, pin } = req.body || {};
  if (!token) return res.status(400).json({ erro: "Token ausente" });
  if (!pinValido(pin)) return res.status(400).json({ erro: "O PIN precisa ter 4 números." });

  const ref = db.collection("diarioTokens").doc(String(token));
  const doc = await ref.get();
  if (!doc.exists) return res.status(404).json({ erro: "Link inválido" });
  if (doc.data().pinHash) {
    return res.status(400).json({ erro: "Já existe um PIN configurado." });
  }

  const salt = crypto.randomBytes(8).toString("hex");
  await ref.update({
    pinHash: hashPin(pin, salt),
    pinSalt: salt,
    tentativasFalhasPin: 0,
    bloqueadoPinAte: null,
  });

  return res.status(200).json({ ok: true });
}

// ---------------------------------------------------------------------------
//  AÇÃO: trocarPin — paciente troca o PIN sabendo o atual
// ---------------------------------------------------------------------------
async function acaoTrocarPin(req, res) {
  const { token, pinAtual, pinNovo } = req.body || {};
  if (!token) return res.status(400).json({ erro: "Token ausente" });
  if (!pinValido(pinNovo)) return res.status(400).json({ erro: "O novo PIN precisa ter 4 números." });

  const ref = db.collection("diarioTokens").doc(String(token));
  const doc = await ref.get();
  if (!doc.exists) return res.status(404).json({ erro: "Link inválido" });

  const dados = doc.data();
  if (!dados.pinHash) return res.status(400).json({ erro: "Nenhum PIN configurado ainda." });
  if (hashPin(pinAtual, dados.pinSalt) !== dados.pinHash) {
    return res.status(400).json({ erro: "PIN atual incorreto." });
  }

  const salt = crypto.randomBytes(8).toString("hex");
  await ref.update({
    pinHash: hashPin(pinNovo, salt),
    pinSalt: salt,
    tentativasFalhasPin: 0,
    bloqueadoPinAte: null,
  });

  return res.status(200).json({ ok: true });
}

// ---------------------------------------------------------------------------
//  AÇÃO: verificarPin — confere o PIN pra desbloquear o Diário, com
//  bloqueio temporário depois de várias tentativas erradas
// ---------------------------------------------------------------------------
async function acaoVerificarPin(req, res) {
  const { token, pin } = req.body || {};
  if (!token) return res.status(400).json({ erro: "Token ausente" });

  const ref = db.collection("diarioTokens").doc(String(token));
  const doc = await ref.get();
  if (!doc.exists) return res.status(404).json({ erro: "Link inválido" });

  const dados = doc.data();
  if (!dados.pinHash) return res.status(400).json({ erro: "Nenhum PIN configurado ainda." });

  if (dados.bloqueadoPinAte && dados.bloqueadoPinAte.toMillis && dados.bloqueadoPinAte.toMillis() > Date.now()) {
    const minutosRestantes = Math.ceil((dados.bloqueadoPinAte.toMillis() - Date.now()) / 60000);
    return res.status(429).json({ erro: `Muitas tentativas erradas. Tenta de novo em ${minutosRestantes} min.` });
  }

  if (!pinValido(pin) || hashPin(pin, dados.pinSalt) !== dados.pinHash) {
    const tentativas = (dados.tentativasFalhasPin || 0) + 1;
    const atualizacao = { tentativasFalhasPin: tentativas };
    if (tentativas >= MAX_TENTATIVAS_PIN) {
      atualizacao.bloqueadoPinAte = admin.firestore.Timestamp.fromMillis(Date.now() + BLOQUEIO_PIN_MS);
      atualizacao.tentativasFalhasPin = 0;
    }
    await ref.update(atualizacao);
    return res.status(400).json({ erro: "PIN incorreto." });
  }

  await ref.update({ tentativasFalhasPin: 0, bloqueadoPinAte: null });
  return res.status(200).json({ ok: true });
}

// ---------------------------------------------------------------------------
//  AÇÃO: token — valida o link permanente
// ---------------------------------------------------------------------------
async function acaoToken(req, res) {
  const { token } = req.query;
  if (!token) return res.status(400).json({ erro: "Token ausente" });

  const doc = await db.collection("diarioTokens").doc(String(token)).get();
  if (!doc.exists) return res.status(404).json({ erro: "Link inválido ou expirado" });

  const dados = doc.data();
  return res.status(200).json({
    pacienteId: dados.pacienteId,
    pacienteNome: dados.pacienteNome || "Paciente",
  });
}

// ---------------------------------------------------------------------------
//  AÇÃO: manifest — manifest.json próprio do paciente
// ---------------------------------------------------------------------------
async function acaoManifest(req, res) {
  const { token } = req.query;
  if (!token) return res.status(400).json({ erro: "Token ausente" });

  const doc = await db.collection("diarioTokens").doc(String(token)).get();
  const nome = doc.exists ? doc.data().pacienteNome || "Paciente" : "Paciente";

  const manifest = {
    name: `Diário — ${nome}`,
    short_name: "Diário",
    description: "Seu espaço pessoal de anotações do Espaço Ciriani",
    start_url: `/diario?token=${encodeURIComponent(token)}`,
    scope: "/diario",
    display: "standalone",
    background_color: "#f4f6f0",
    theme_color: "#1C3D2E",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };

  res.setHeader("Content-Type", "application/manifest+json");
  return res.status(200).json(manifest);
}

// ---------------------------------------------------------------------------
//  AÇÃO: listar — histórico completo do próprio paciente
// ---------------------------------------------------------------------------
async function acaoListar(req, res) {
  const { token } = req.query;
  if (!token) return res.status(400).json({ erro: "Token ausente" });

  const tokenDoc = await db.collection("diarioTokens").doc(String(token)).get();
  if (!tokenDoc.exists) return res.status(404).json({ erro: "Link inválido" });

  const { pacienteId } = tokenDoc.data();

  const snap = await db
    .collection("diarios")
    .where("pacienteId", "==", pacienteId)
    .orderBy("criadoEm", "desc")
    .get();

  const registros = await Promise.all(
    snap.docs.map(async (doc) => {
      const d = doc.data();
      const item = {
        id: doc.id,
        tipo: d.tipo,
        conteudo: d.conteudo || null,
        visibilidade: d.visibilidade,
        statusPagamento: d.statusPagamento || null,
        formatoResposta: d.formatoResposta || null,
        chamadaRealizada: d.chamadaRealizada || false,
        criadoEm: d.criadoEm ? d.criadoEm.toDate().toISOString() : null,
      };

      // pedidos de orientação ainda não pagos não aparecem no histórico —
      // só depois que o pagamento é confirmado (ou se nem chegou a virar
      // pedido de pagamento, como as anotações normais e as de risco)
      if (d.statusPagamento && d.statusPagamento !== "pago" && d.statusPagamento !== "n/a") {
        return null;
      }

      if (d.tipo === "audio" && d.audioPath) {
        try {
          const [url] = await bucket.file(d.audioPath).getSignedUrl({
            action: "read",
            expires: Date.now() + 60 * 60 * 1000,
          });
          item.audioUrl = url;
        } catch (e) {
          console.error("Erro ao gerar URL assinada:", e);
          item.audioUrl = null;
        }
      }

      // pedidos de orientação pagos trazem a conversa junto (resposta do
      // psicólogo, réplica, resposta final)
      if (d.visibilidade === "orientacao" && d.statusPagamento === "pago") {
        const msgsSnap = await db
          .collection("diarios")
          .doc(doc.id)
          .collection("mensagens")
          .orderBy("criadoEm", "asc")
          .get();

        item.mensagens = await Promise.all(
          msgsSnap.docs.map(async (m) => {
            const md = m.data();
            const msg = {
              id: m.id,
              autor: md.autor,
              tipo: md.tipo,
              conteudo: md.conteudo || null,
              criadoEm: md.criadoEm ? md.criadoEm.toDate().toISOString() : null,
            };
            if (md.tipo === "audio" && md.audioPath) {
              try {
                const [url] = await bucket.file(md.audioPath).getSignedUrl({
                  action: "read",
                  expires: Date.now() + 60 * 60 * 1000,
                });
                msg.audioUrl = url;
              } catch (e) {
                msg.audioUrl = null;
              }
            }
            return msg;
          })
        );

        // a réplica só é permitida logo depois da 1ª resposta do psicólogo
        item.podeReplicar = item.mensagens.length === 1 && item.mensagens[0].autor === "psicologo";
        item.conversaEncerrada = item.mensagens.length >= 3;
      }

      return item;
    })
  );

  return res.status(200).json({ registros: registros.filter(Boolean) });
}

// ---------------------------------------------------------------------------
//  AÇÃO: salvar — grava anotação PRIVADA ou VISÍVEL (não orientação — essa
//  passa pelo fluxo de pagamento em acaoIniciarPagamento)
// ---------------------------------------------------------------------------
async function acaoSalvar(req, res) {
  const { token, tipo, conteudo, audioBase64, visibilidade } = req.body || {};

  if (!token) return res.status(400).json({ erro: "Token ausente" });
  if (!["texto", "audio"].includes(tipo)) return res.status(400).json({ erro: "Tipo inválido" });
  if (!["privado", "visivel"].includes(visibilidade)) {
    return res.status(400).json({ erro: "Visibilidade inválida" });
  }
  if (tipo === "texto" && !conteudo?.trim()) {
    return res.status(400).json({ erro: "Conteúdo vazio" });
  }
  if (tipo === "audio" && !audioBase64) {
    return res.status(400).json({ erro: "Áudio ausente" });
  }

  const tokenDoc = await db.collection("diarioTokens").doc(String(token)).get();
  if (!tokenDoc.exists) return res.status(404).json({ erro: "Link inválido" });

  const { pacienteId, pacienteNome } = tokenDoc.data();

  const registro = {
    pacienteId,
    pacienteNome: pacienteNome || "Paciente",
    tipo,
    visibilidade,
    conversadoNaSessao: false,
    criadoEm: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (tipo === "texto") {
    registro.conteudo = conteudo.trim();
  }

  if (tipo === "audio") {
    const matches = audioBase64.match(/^data:(audio\/\w+);base64,(.+)$/);
    if (!matches) return res.status(400).json({ erro: "Formato de áudio inválido" });

    const mimeType = matches[1];
    const buffer = Buffer.from(matches[2], "base64");

    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ erro: "Áudio muito grande" });
    }

    const extensao = mimeType.split("/")[1] || "webm";
    const caminho = `diarios/${pacienteId}/${Date.now()}.${extensao}`;
    await bucket.file(caminho).save(buffer, { metadata: { contentType: mimeType } });

    registro.audioPath = caminho;
    registro.audioMimeType = mimeType;
  }

  const docRef = await db.collection("diarios").add(registro);

  if (visibilidade === "visivel") {
    const resumo = tipo === "texto" ? conteudo.trim().slice(0, 80) : "(áudio)";
    await notificarPush(
      "📓 Nova anotação no Diário",
      `${pacienteNome || "Paciente"} escreveu: "${resumo}${resumo.length >= 80 ? "..." : ""}"`,
      { tipo: "diario_anotacao", pacienteId: String(pacienteId), diarioId: docRef.id }
    ).catch((e) => console.error("Falha ao notificar anotação:", e));

    registrarNotificacao({
      tipo: "diario_anotacao",
      titulo: "📓 Nova anotação no Diário",
      mensagem: tipo === "texto" ? resumo + (resumo.length >= 80 ? "..." : "") : "Nova anotação em áudio.",
      pacienteId,
      pacienteNome: pacienteNome || "Paciente",
      dados: { diarioId: docRef.id },
    }).catch((e) => console.error("Falha ao registrar notificação:", e));
  }

  return res.status(200).json({ ok: true, id: docRef.id });
}

// ---------------------------------------------------------------------------
//  AÇÃO: iniciarPagamento — roda a triagem de risco; se seguro, cria o
//  registro pendente e devolve o link de checkout da InfinityPay; se risco,
//  bloqueia, alerta o terapeuta e devolve sinal pro front mostrar acolhimento
// ---------------------------------------------------------------------------
async function acaoIniciarPagamento(req, res) {
  const { token, tipo, conteudo, audioBase64, formatoResposta, respostasRisco } = req.body || {};

  if (!token) return res.status(400).json({ erro: "Token ausente" });
  if (!["texto", "audio"].includes(tipo)) return res.status(400).json({ erro: "Tipo inválido" });
  if (!PRECOS_ORIENTACAO[formatoResposta]) {
    return res.status(400).json({ erro: "Formato de resposta inválido" });
  }
  if (tipo === "texto" && !conteudo?.trim()) {
    return res.status(400).json({ erro: "Conteúdo vazio" });
  }
  if (tipo === "audio" && !audioBase64) {
    return res.status(400).json({ erro: "Áudio ausente" });
  }

  const tokenDoc = await db.collection("diarioTokens").doc(String(token)).get();
  if (!tokenDoc.exists) return res.status(404).json({ erro: "Link inválido" });

  const { pacienteId, pacienteNome } = tokenDoc.data();
  const nome = pacienteNome || "Paciente";

  const emRisco = avaliarRisco(respostasRisco);

  // monta o registro base (igual nos dois casos)
  const registro = {
    pacienteId,
    pacienteNome: nome,
    tipo,
    visibilidade: emRisco ? "privado" : "pendente", // só vira "orientacao" quando o webhook confirmar o pagamento
    formatoResposta,
    statusPagamento: emRisco ? "n/a" : "aguardando_pagamento",
    riscoDetectadoNaTriagem: emRisco,
    conversadoNaSessao: false,
    criadoEm: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (tipo === "texto") {
    registro.conteudo = conteudo.trim();
  } else {
    const matches = audioBase64.match(/^data:(audio\/\w+);base64,(.+)$/);
    if (!matches) return res.status(400).json({ erro: "Formato de áudio inválido" });
    const mimeType = matches[1];
    const buffer = Buffer.from(matches[2], "base64");
    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ erro: "Áudio muito grande" });
    }
    const extensao = mimeType.split("/")[1] || "webm";
    const caminho = `diarios/${pacienteId}/${Date.now()}.${extensao}`;
    await bucket.file(caminho).save(buffer, { metadata: { contentType: mimeType } });
    registro.audioPath = caminho;
    registro.audioMimeType = mimeType;
  }

  const docRef = await db.collection("diarios").add(registro);

  // -------- caminho de risco: bloqueia pagamento, alerta na hora ----------
  if (emRisco) {
    await db.collection("alertasRisco").add({
      pacienteId,
      pacienteNome: nome,
      motivo: "Risco detectado na triagem do Diário (pedido de orientação)",
      origem: "diario",
      diarioId: docRef.id,
      criadoEm: admin.firestore.FieldValue.serverTimestamp(),
      lido: false,
    });

    await notificarPush(
      "🚨 Risco detectado no Diário",
      `${nome} sinalizou risco na triagem ao pedir orientação. Abra a ficha.`,
      { tipo: "risco_diario", pacienteId: String(pacienteId) }
    ).catch((e) => console.error("Falha ao notificar risco:", e));

    await registrarNotificacao({
      tipo: "diario_risco",
      titulo: "🚨 Risco detectado no Diário",
      mensagem: `${nome} sinalizou risco na triagem ao pedir orientação.`,
      pacienteId,
      pacienteNome: nome,
      dados: { diarioId: docRef.id },
    }).catch((e) => console.error("Falha ao registrar notificação:", e));

    return res.status(200).json({ risco: true });
  }

  // -------- caminho seguro: gera o link de pagamento na InfinityPay -------
  try {
    const resposta = await fetch("https://api.checkout.infinitepay.io/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        handle: INFINITEPAY_HANDLE,
        redirect_url: `${BASE_URL}/diario?token=${encodeURIComponent(token)}&pagamento=retorno&pedido=${docRef.id}`,
        webhook_url: `${BASE_URL}/api/diario?acao=webhookPagamento`,
        order_nsu: docRef.id,
        customer: { name: nome },
        items: [
          {
            quantity: 1,
            price: PRECOS_ORIENTACAO[formatoResposta],
            description: DESCRICAO_FORMATO[formatoResposta],
          },
        ],
      }),
    });

    const dados = await resposta.json();
    if (!resposta.ok || !dados.url) {
      console.error("Erro InfinityPay:", dados);
      return res.status(502).json({ erro: "Não consegui gerar o link de pagamento. Tenta de novo." });
    }

    return res.status(200).json({ risco: false, url: dados.url, pedidoId: docRef.id });
  } catch (e) {
    console.error("Erro ao chamar InfinityPay:", e);
    return res.status(502).json({ erro: "Não consegui gerar o link de pagamento. Tenta de novo." });
  }
}

// ---------------------------------------------------------------------------
//  AÇÃO: webhookPagamento — chamado pela InfinityPay quando o pagamento cai
// ---------------------------------------------------------------------------
async function acaoWebhookPagamento(req, res) {
  const { order_nsu, amount, paid_amount, capture_method, transaction_nsu, receipt_url } =
    req.body || {};

  if (!order_nsu) {
    return res.status(400).json({ success: false, message: "order_nsu ausente" });
  }

  const docRef = db.collection("diarios").doc(String(order_nsu));
  const doc = await docRef.get();

  if (!doc.exists) {
    return res.status(400).json({ success: false, message: "Pedido não encontrado" });
  }

  const dados = doc.data();

  // já processado (a InfinityPay pode reenviar o mesmo webhook)
  if (dados.statusPagamento === "pago") {
    return res.status(200).json({ success: true, message: null });
  }

  await docRef.update({
    statusPagamento: "pago",
    visibilidade: "orientacao",
    pagoEm: admin.firestore.FieldValue.serverTimestamp(),
    valorPago: paid_amount || amount || null,
    metodoPagamento: capture_method || null,
    transactionNsu: transaction_nsu || null,
    receiptUrl: receipt_url || null,
  });

  await notificarPush(
    "💰 Orientação paga",
    `${dados.pacienteNome} pagou por ${DESCRICAO_FORMATO[dados.formatoResposta] || "orientação"}. Abra o Diário na ficha.`,
    { tipo: "orientacao_paga", pacienteId: String(dados.pacienteId), diarioId: doc.id }
  ).catch((e) => console.error("Falha ao notificar pagamento:", e));

  await registrarNotificacao({
    tipo: "diario_pagamento",
    titulo: "💰 Orientação paga",
    mensagem: `${dados.pacienteNome} pagou por ${DESCRICAO_FORMATO[dados.formatoResposta] || "orientação"}.`,
    pacienteId: dados.pacienteId,
    pacienteNome: dados.pacienteNome,
    dados: { diarioId: doc.id, formatoResposta: dados.formatoResposta || null },
  }).catch((e) => console.error("Falha ao registrar notificação:", e));

  return res.status(200).json({ success: true, message: null });
}

// ---------------------------------------------------------------------------
//  AÇÃO: statusPagamento — o paciente confere se o pagamento já confirmou
//  (usado na tela de retorno, como fallback enquanto o webhook não chega)
// ---------------------------------------------------------------------------
async function acaoStatusPagamento(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).json({ erro: "id ausente" });

  const doc = await db.collection("diarios").doc(String(id)).get();
  if (!doc.exists) return res.status(404).json({ erro: "Pedido não encontrado" });

  return res.status(200).json({ statusPagamento: doc.data().statusPagamento || "desconhecido" });
}

// ---------------------------------------------------------------------------
//  AÇÃO: excluir — paciente apaga qualquer anotação própria, inclusive
//  pedidos de orientação pagos. Se tiver conversa (mensagens), apaga tudo
//  em cascata (mensagens + áudios no Storage).
// ---------------------------------------------------------------------------
async function acaoExcluir(req, res) {
  const { token, diarioId } = req.body || {};
  if (!token) return res.status(400).json({ erro: "Token ausente" });
  if (!diarioId) return res.status(400).json({ erro: "Pedido ausente" });

  const tokenDoc = await db.collection("diarioTokens").doc(String(token)).get();
  if (!tokenDoc.exists) return res.status(404).json({ erro: "Link inválido" });
  const { pacienteId } = tokenDoc.data();

  const diarioRef = db.collection("diarios").doc(String(diarioId));
  const diarioDoc = await diarioRef.get();
  if (!diarioDoc.exists) return res.status(404).json({ erro: "Anotação não encontrada" });

  const dados = diarioDoc.data();
  if (dados.pacienteId !== pacienteId) {
    return res.status(403).json({ erro: "Essa anotação não pertence a esse link" });
  }

  // apaga o áudio da pergunta original, se tiver
  if (dados.tipo === "audio" && dados.audioPath) {
    await bucket.file(dados.audioPath).delete().catch((e) => console.error("Falha ao apagar áudio:", e));
  }

  // apaga a conversa inteira (mensagens + áudios de cada mensagem)
  const msgsSnap = await diarioRef.collection("mensagens").get();
  await Promise.all(
    msgsSnap.docs.map(async (m) => {
      const md = m.data();
      if (md.tipo === "audio" && md.audioPath) {
        await bucket.file(md.audioPath).delete().catch((e) => console.error("Falha ao apagar áudio da mensagem:", e));
      }
      await m.ref.delete();
    })
  );

  await diarioRef.delete();
  return res.status(200).json({ ok: true });
}

// ---------------------------------------------------------------------------
//  AÇÃO: enviarReplica — paciente responde depois da 1ª resposta do
//  psicólogo (uma réplica só, depois disso a conversa aguarda a resposta
//  final e encerra)
// ---------------------------------------------------------------------------
async function acaoEnviarReplica(req, res) {
  const { token, diarioId, tipo, conteudo, audioBase64 } = req.body || {};

  if (!token) return res.status(400).json({ erro: "Token ausente" });
  if (!diarioId) return res.status(400).json({ erro: "Pedido ausente" });
  if (!["texto", "audio"].includes(tipo)) return res.status(400).json({ erro: "Tipo inválido" });
  if (tipo === "texto" && !conteudo?.trim()) return res.status(400).json({ erro: "Conteúdo vazio" });
  if (tipo === "audio" && !audioBase64) return res.status(400).json({ erro: "Áudio ausente" });

  const tokenDoc = await db.collection("diarioTokens").doc(String(token)).get();
  if (!tokenDoc.exists) return res.status(404).json({ erro: "Link inválido" });
  const { pacienteId } = tokenDoc.data();

  const diarioRef = db.collection("diarios").doc(String(diarioId));
  const diarioDoc = await diarioRef.get();
  if (!diarioDoc.exists) return res.status(404).json({ erro: "Pedido não encontrado" });

  const dados = diarioDoc.data();
  if (dados.pacienteId !== pacienteId) {
    return res.status(403).json({ erro: "Esse pedido não pertence a esse link" });
  }
  if (dados.visibilidade !== "orientacao" || dados.statusPagamento !== "pago") {
    return res.status(400).json({ erro: "Esse pedido ainda não está liberado para conversa" });
  }

  const msgsSnap = await diarioRef.collection("mensagens").orderBy("criadoEm", "asc").get();
  const mensagens = msgsSnap.docs.map((d) => d.data());

  if (mensagens.length !== 1 || mensagens[0].autor !== "psicologo") {
    return res.status(400).json({
      erro:
        mensagens.length === 0
          ? "Seu psicólogo ainda não respondeu."
          : "Você já usou sua réplica nessa orientação.",
    });
  }

  const mensagem = { autor: "paciente", tipo, criadoEm: admin.firestore.FieldValue.serverTimestamp() };

  if (tipo === "texto") {
    mensagem.conteudo = conteudo.trim();
  } else {
    const matches = audioBase64.match(/^data:(audio\/\w+);base64,(.+)$/);
    if (!matches) return res.status(400).json({ erro: "Formato de áudio inválido" });
    const mimeType = matches[1];
    const buffer = Buffer.from(matches[2], "base64");
    if (buffer.length > 5 * 1024 * 1024) return res.status(400).json({ erro: "Áudio muito grande" });
    const extensao = mimeType.split("/")[1] || "webm";
    const caminho = `diarios/${pacienteId}/respostas/${Date.now()}.${extensao}`;
    await bucket.file(caminho).save(buffer, { metadata: { contentType: mimeType } });
    mensagem.audioPath = caminho;
    mensagem.audioMimeType = mimeType;
  }

  await diarioRef.collection("mensagens").add(mensagem);

  await notificarPush(
    "💬 Réplica na orientação",
    `${dados.pacienteNome} respondeu na conversa de orientação. Abra o Diário na ficha.`,
    { tipo: "replica_diario", pacienteId: String(pacienteId), diarioId: String(diarioId) }
  ).catch((e) => console.error("Falha ao notificar réplica:", e));

  await registrarNotificacao({
    tipo: "diario_replica",
    titulo: "💬 Réplica na orientação",
    mensagem: `${dados.pacienteNome} respondeu na conversa de orientação.`,
    pacienteId,
    pacienteNome: dados.pacienteNome,
    dados: { diarioId: String(diarioId) },
  }).catch((e) => console.error("Falha ao registrar notificação:", e));

  return res.status(200).json({ ok: true });
}

// ---------------------------------------------------------------------------
//  Roteador
// ---------------------------------------------------------------------------
const handler = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const acao = req.query?.acao || req.body?.acao;

  try {
    if (req.method === "GET" && acao === "token") return await acaoToken(req, res);
    if (req.method === "GET" && acao === "listar") return await acaoListar(req, res);
    if (req.method === "GET" && acao === "manifest") return await acaoManifest(req, res);
    if (req.method === "GET" && acao === "statusPagamento") return await acaoStatusPagamento(req, res);
    if (req.method === "GET" && acao === "temPin") return await acaoTemPin(req, res);
    if (req.method === "POST" && acao === "definirPin") return await acaoDefinirPin(req, res);
    if (req.method === "POST" && acao === "trocarPin") return await acaoTrocarPin(req, res);
    if (req.method === "POST" && acao === "verificarPin") return await acaoVerificarPin(req, res);
    if (req.method === "POST" && acao === "salvar") return await acaoSalvar(req, res);
    if (req.method === "POST" && acao === "iniciarPagamento") return await acaoIniciarPagamento(req, res);
    if (req.method === "POST" && acao === "webhookPagamento") return await acaoWebhookPagamento(req, res);
    if (req.method === "POST" && acao === "enviarReplica") return await acaoEnviarReplica(req, res);
    if (req.method === "POST" && acao === "excluir") return await acaoExcluir(req, res);

    return res.status(400).json({ erro: "Ação inválida" });
  } catch (erro) {
    console.error(`Erro no diário (ação: ${acao}):`, erro);
    return res.status(500).json({ erro: "Erro interno" });
  }
};

handler.config = {
  api: {
    bodyParser: {
      sizeLimit: "6mb",
    },
  },
};

module.exports = handler;
module.exports.config = handler.config;