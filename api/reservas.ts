import type { VercelRequest, VercelResponse } from "@vercel/node";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

import {
  FieldValue,
  Timestamp,
  getFirestore
} from "firebase-admin/firestore";

// =========================================
// CONFIGURAÇÕES DA CAMPANHA
// =========================================

const UID_ADMIN = "aP2oK0J58GWViujxUwIvf6jx0dk1";

const TOTAL_NUMEROS = 200;
const VALOR_NUMERO = 20;
const LIMITE_SELECAO = 20;

const CAMPANHA = "micropigmentacao-ayalla-santana";

// =========================================
// CONEXÃO COM FIREBASE ADMIN
// =========================================

function obterFirebaseAdmin() {
  const credencialJSON =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!credencialJSON) {
    throw new Error("CREDENCIAL_NAO_CONFIGURADA");
  }

  let credencial;

  try {
    let textoCredencial = credencialJSON.trim();

    if (/^"type"\s*:/.test(textoCredencial)) {
      textoCredencial = "{" + textoCredencial;
    }

    credencial = JSON.parse(textoCredencial);
  } catch (erro) {
    console.error("Falha ao interpretar credencial:", erro);

    throw new Error("CREDENCIAL_JSON_INVALIDO");
  }

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert(credencial)
        });

  return {
    auth: getAuth(app),
    db: getFirestore(app)
  };
}

// =========================================
// VALIDAR NÚMEROS
// =========================================

function numeroValido(numero: unknown): numero is number {
  return (
    typeof numero === "number" &&
    Number.isInteger(numero) &&
    numero >= 1 &&
    numero <= TOTAL_NUMEROS
  );
}

// =========================================
// API DE RESERVAS
// =========================================

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      erro: "Método não permitido."
    });
  }

  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({
        erro: "Autenticação necessária."
      });
    }

    const token = authorization.substring(7);

    const { auth, db } = obterFirebaseAdmin();

    // =========================================
    // VALIDAR AUTENTICAÇÃO
    // =========================================

    const usuario = await auth
      .verifyIdToken(token)
      .catch(() => null);

    if (!usuario) {
      return res.status(401).json({
        erro: "Sessão inválida ou expirada."
      });
    }

    // =========================================
    // VALIDAR CORPO DA REQUISIÇÃO
    // =========================================

    let corpo;

    try {
      corpo =
        typeof req.body === "string"
          ? JSON.parse(req.body)
          : req.body ?? {};
    } catch {
      return res.status(400).json({
        erro: "Formato da solicitação inválido."
      });
    }

    if (
      !corpo ||
      typeof corpo !== "object" ||
      Array.isArray(corpo)
    ) {
      return res.status(400).json({
        erro: "Solicitação inválida."
      });
    }

    const { acao, reservaId } = corpo;

    // =========================================
    // AÇÕES ADMINISTRATIVAS
    // =========================================

    if (
      acao === "confirmar" ||
      acao === "negar" ||
      acao === "excluir"
    ) {
      if (usuario.uid !== UID_ADMIN) {
        return res.status(403).json({
          erro: "Você não tem permissão para realizar esta ação."
        });
      }

      if (
        typeof reservaId !== "string" ||
        reservaId.trim().length === 0 ||
        reservaId.includes("/")
      ) {
        return res.status(400).json({
          erro: "Identificação da solicitação inválida."
        });
      }

      const reservaRef = db
        .collection("reservas")
        .doc(reservaId);

      // =========================================
      // EXCLUIR SOMENTE RESERVAS CONFIRMADAS
      // =========================================

      if (acao === "excluir") {
        await db.runTransaction(async (transaction) => {
          const reservaDoc = await transaction.get(reservaRef);

          if (!reservaDoc.exists) {
            throw new Error("RESERVA_NAO_ENCONTRADA");
          }

          const reserva = reservaDoc.data()!;

          if (reserva.status !== "confirmado") {
            throw new Error("RESERVA_NAO_CONFIRMADA");
          }

          if (
            !Array.isArray(reserva.numeros) ||
            reserva.numeros.length === 0
          ) {
            throw new Error("RESERVA_SEM_NUMEROS");
          }

          const numeros = reserva.numeros as number[];

          const referencias = numeros.map((numero) => {
            if (!numeroValido(numero)) {
              throw new Error("NUMERO_INVALIDO");
            }

            const id = String(numero).padStart(3, "0");

            return db.collection("numeros").doc(id);
          });

          const documentos = await Promise.all(
            referencias.map((referencia) =>
              transaction.get(referencia)
            )
          );

          // Verifica se todos os números continuam
          // vendidos e vinculados à reserva.

          for (const documento of documentos) {
            if (!documento.exists) {
              throw new Error("NUMERO_NAO_ENCONTRADO");
            }

            const dados = documento.data();

            if (
              dados?.status !== "vendido" ||
              dados?.reservaId !== reservaId
            ) {
              throw new Error("RESERVA_INCONSISTENTE");
            }
          }

          // Exclui somente a solicitação.
          // Os números permanecem vendidos.

          transaction.delete(reservaRef);
        });

        return res.status(200).json({
          sucesso: true,
          mensagem:
            "Solicitação confirmada excluída com sucesso."
        });
      }

      // =========================================
      // CONFIRMAR OU NEGAR SOLICITAÇÃO
      // =========================================

      const resultado = await db.runTransaction(
        async (transaction) => {
          const reservaDoc = await transaction.get(reservaRef);

          if (!reservaDoc.exists) {
            throw new Error("RESERVA_NAO_ENCONTRADA");
          }

          const reserva = reservaDoc.data()!;

          if (reserva.status !== "pendente") {
            throw new Error("RESERVA_JA_PROCESSADA");
          }

          if (
            !Array.isArray(reserva.numeros) ||
            reserva.numeros.length === 0
          ) {
            throw new Error("RESERVA_SEM_NUMEROS");
          }

          const numeros = reserva.numeros as number[];

          const referencias = numeros.map((numero) => {
            if (!numeroValido(numero)) {
              throw new Error("NUMERO_INVALIDO");
            }

            const id = String(numero).padStart(3, "0");

            return db.collection("numeros").doc(id);
          });

          // Todas as leituras acontecem antes
          // das operações de escrita.

          const documentos = await Promise.all(
            referencias.map((referencia) =>
              transaction.get(referencia)
            )
          );

          // Verifica se todos os números pertencem
          // à solicitação que será processada.

          for (const documento of documentos) {
            if (!documento.exists) {
              throw new Error("NUMERO_NAO_ENCONTRADO");
            }

            const dados = documento.data();

            if (
              dados?.status !== "reservado" ||
              dados?.reservaId !== reservaId
            ) {
              throw new Error("RESERVA_INCONSISTENTE");
            }
          }

          // =========================================
          // CONFIRMAR SOLICITAÇÃO
          // =========================================

          if (acao === "confirmar") {
            referencias.forEach((referencia) => {
              transaction.update(referencia, {
                status: "vendido",
                atualizadoEm: FieldValue.serverTimestamp()
              });
            });

            transaction.update(reservaRef, {
              status: "confirmado",
              confirmadoEm: FieldValue.serverTimestamp(),
              atualizadoEm: FieldValue.serverTimestamp()
            });
          }

          // =========================================
          // NEGAR SOLICITAÇÃO
          // =========================================

          if (acao === "negar") {
            referencias.forEach((referencia) => {
              transaction.update(referencia, {
                status: "disponivel",
                reservaId: null,
                participanteId: null,
                atualizadoEm: FieldValue.serverTimestamp()
              });
            });

            transaction.update(reservaRef, {
              status: "negado",
              negadoEm: FieldValue.serverTimestamp(),
              atualizadoEm: FieldValue.serverTimestamp()
            });
          }

          return {
            reservaId,
            status:
              acao === "confirmar"
                ? "confirmado"
                : "negado",
            quantidade: numeros.length
          };
        }
      );

      return res.status(200).json({
        sucesso: true,

        mensagem:
          acao === "confirmar"
            ? "Solicitação confirmada."
            : "Solicitação negada e números liberados.",

        reserva: resultado
      });
    }

    // =========================================
    // BLOQUEAR AÇÕES DESCONHECIDAS
    // =========================================

    if (acao !== undefined) {
      return res.status(400).json({
        erro: "Ação inválida."
      });
    }

    // =========================================
    // REGISTRAR SOLICITAÇÃO DO VISITANTE
    // =========================================

    if (
      usuario.firebase?.sign_in_provider !== "anonymous"
    ) {
      return res.status(403).json({
        erro: "Esta operação é permitida somente para visitantes."
      });
    }

    const { nome, whatsapp, numeros } = corpo;

    // =========================================
    // VALIDAR NOME
    // =========================================

    const nomeLimpo =
      typeof nome === "string"
        ? nome.trim().replace(/\s+/g, " ")
        : "";

    if (
      nomeLimpo.length < 3 ||
      nomeLimpo.length > 100 ||
      nomeLimpo.split(" ").length < 2
    ) {
      return res.status(400).json({
        erro: "Informe seu nome completo."
      });
    }

    // =========================================
    // VALIDAR WHATSAPP
    // =========================================

    const telefoneLimpo =
      typeof whatsapp === "string"
        ? whatsapp.replace(/\D/g, "")
        : "";

    if (!/^\d{10,11}$/.test(telefoneLimpo)) {
      return res.status(400).json({
        erro: "WhatsApp inválido."
      });
    }

    // =========================================
    // VALIDAR NÚMEROS SELECIONADOS
    // =========================================

    if (
      !Array.isArray(numeros) ||
      numeros.length < 1 ||
      numeros.length > LIMITE_SELECAO ||
      numeros.some(
        (numero: unknown) => !numeroValido(numero)
      ) ||
      new Set(numeros).size !== numeros.length
    ) {
      return res.status(400).json({
        erro:
          "Selecione de 1 a 20 números válidos, entre 001 e 200."
      });
    }

    const reservaRef = db
      .collection("reservas")
      .doc();

    const configuracaoRef = db
      .collection("configuracoes")
      .doc("campanha");

    const numerosOrdenados = [...numeros].sort(
      (a: number, b: number) => a - b
    );

    const referenciasNumeros = numerosOrdenados.map(
      (numero: number) =>
        db.collection("numeros").doc(
          String(numero).padStart(3, "0")
        )
    );

    // =========================================
    // TRANSAÇÃO DE RESERVA
    // =========================================

    const resultado = await db.runTransaction(
      async (transaction) => {
        const configuracaoDoc =
          await transaction.get(configuracaoRef);

        if (!configuracaoDoc.exists) {
          throw new Error("CONFIGURACAO_NAO_ENCONTRADA");
        }

        const configuracao = configuracaoDoc.data()!;

        const valorNumero = Number(
          configuracao.valorNumero
        );

        const quantidadeNumeros = Number(
          configuracao.quantidadeNumeros
        );

        const prazoReserva = Number(
          configuracao.prazoReserva
        );

        // =========================================
        // VALIDAR CONFIGURAÇÕES DA NOVA CAMPANHA
        // =========================================

        if (
          valorNumero !== VALOR_NUMERO ||
          quantidadeNumeros !== TOTAL_NUMEROS ||
          !Number.isInteger(prazoReserva) ||
          prazoReserva <= 0
        ) {
          throw new Error("CONFIGURACAO_INVALIDA");
        }

        // =========================================
        // CONSULTAR NÚMEROS
        // =========================================

        const documentosNumeros = await Promise.all(
          referenciasNumeros.map((referencia) =>
            transaction.get(referencia)
          )
        );

        // =========================================
        // VERIFICAR DISPONIBILIDADE
        // =========================================

        for (const documento of documentosNumeros) {
          if (!documento.exists) {
            throw new Error("NUMERO_NAO_ENCONTRADO");
          }

          if (documento.data()?.status !== "disponivel") {
            throw new Error("NUMERO_INDISPONIVEL");
          }
        }

        // =========================================
        // CALCULAR PRAZO E VALOR
        // =========================================

        const agora = new Date();

        const expiraEm = new Date(
          agora.getTime() +
            prazoReserva * 60 * 1000
        );

        const valorTotal =
          numerosOrdenados.length * VALOR_NUMERO;

        // =========================================
        // CRIAR DOCUMENTO DA RESERVA
        // =========================================

        transaction.set(reservaRef, {
          nome: nomeLimpo,

          whatsapp: telefoneLimpo,

          numeros: numerosOrdenados,

          quantidade: numerosOrdenados.length,

          valorTotal,

          status: "pendente",

          participanteId: usuario.uid,

          criadoEm: FieldValue.serverTimestamp(),

          expiraEm: Timestamp.fromDate(expiraEm),

          origem: "site",

          campanha: CAMPANHA
        });

        // =========================================
        // MARCAR NÚMEROS COMO RESERVADOS
        // =========================================

        referenciasNumeros.forEach((referencia) => {
          transaction.update(referencia, {
            status: "reservado",

            reservaId: reservaRef.id,

            participanteId: usuario.uid,

            atualizadoEm: FieldValue.serverTimestamp()
          });
        });

        return {
          reservaId: reservaRef.id,

          quantidade: numerosOrdenados.length,

          valorTotal,

          expiraEm: expiraEm.toISOString()
        };
      }
    );

    // =========================================
    // RESERVA REGISTRADA COM SUCESSO
    // =========================================

    return res.status(201).json({
      sucesso: true,

      mensagem: "Solicitação registrada com sucesso.",

      reserva: resultado
    });

  } catch (erro: unknown) {
    console.error("Erro na API de reservas:", erro);

    const codigoErro =
      erro instanceof Error ? erro.message : "";

    // =========================================
    // TRATAMENTO DE ERROS
    // =========================================

    if (codigoErro === "NUMERO_INDISPONIVEL") {
      return res.status(409).json({
        erro: "Um ou mais números não estão mais disponíveis."
      });
    }

    if (codigoErro === "RESERVA_NAO_ENCONTRADA") {
      return res.status(404).json({
        erro: "Solicitação não encontrada."
      });
    }

    if (codigoErro === "RESERVA_JA_PROCESSADA") {
      return res.status(409).json({
        erro: "Esta solicitação já foi processada."
      });
    }

    if (codigoErro === "RESERVA_NAO_CONFIRMADA") {
      return res.status(409).json({
        erro:
          "Somente solicitações confirmadas podem ser excluídas."
      });
    }

    if (
      codigoErro === "CONFIGURACAO_NAO_ENCONTRADA" ||
      codigoErro === "CONFIGURACAO_INVALIDA"
    ) {
      return res.status(503).json({
        erro:
          "A campanha ainda não está configurada corretamente. Tente novamente mais tarde."
      });
    }

    if (
      codigoErro === "NUMERO_NAO_ENCONTRADO" ||
      codigoErro === "RESERVA_SEM_NUMEROS" ||
      codigoErro === "NUMERO_INVALIDO" ||
      codigoErro === "RESERVA_INCONSISTENTE"
    ) {
      return res.status(400).json({
        erro:
          "Não foi possível validar os dados da solicitação."
      });
    }

    if (codigoErro === "CREDENCIAL_NAO_CONFIGURADA") {
      return res.status(500).json({
        erro:
          "A credencial do servidor não está configurada."
      });
    }

    if (codigoErro === "CREDENCIAL_JSON_INVALIDO") {
      return res.status(500).json({
        erro:
          "A credencial do servidor está em formato inválido."
      });
    }

    return res.status(500).json({
      erro: "Erro interno ao processar a solicitação."
    });
  }
}