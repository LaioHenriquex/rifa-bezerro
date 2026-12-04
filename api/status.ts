import type { VercelRequest, VercelResponse } from "@vercel/node";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { liberarReservasExpiradas } from "../src/lib/expirarReservas.js";

// =========================================
// CONFIGURAÇÕES DA CAMPANHA
// =========================================

const TOTAL_NUMEROS = 200;
const VALOR_NUMERO = 20;

type StatusNumero = "disponivel" | "reservado" | "vendido";

// =========================================
// CONEXÃO COM FIREBASE ADMIN
// =========================================

function obterBanco() {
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
    console.error(
      "Falha ao interpretar credencial:",
      erro
    );

    throw new Error("CREDENCIAL_JSON_INVALIDO");
  }

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert(credencial)
        });

  return getFirestore(app);
}

// =========================================
// API DE STATUS DA CAMPANHA
// =========================================

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    return res.status(405).json({
      erro: "Método não permitido."
    });
  }

  try {
    const db = obterBanco();

    // =========================================
    // CONSULTAR CONFIGURAÇÕES
    // =========================================

    const documentoConfiguracao = await db
      .collection("configuracoes")
      .doc("campanha")
      .get();

    if (!documentoConfiguracao.exists) {
      return res.status(404).json({
        erro: "Configuração da campanha não encontrada."
      });
    }

    const configuracao = documentoConfiguracao.data()!;

    // =========================================
    // VALIDAR CONFIGURAÇÕES DA NOVA CAMPANHA
    // =========================================

    if (
      Number(configuracao.quantidadeNumeros) !== TOTAL_NUMEROS ||
      Number(configuracao.valorNumero) !== VALOR_NUMERO
    ) {
      return res.status(503).json({
        erro: "A campanha está sendo configurada. Tente novamente mais tarde."
      });
    }

    // =========================================
    // LIBERAR RESERVAS EXPIRADAS
    // =========================================

    await liberarReservasExpiradas(db);

    // =========================================
    // CONSULTAR SOMENTE OS 200 NÚMEROS
    // =========================================

    const documentosNumeros = await db
      .collection("numeros")
      .where("numero", ">=", 1)
      .where("numero", "<=", TOTAL_NUMEROS)
      .get();

    const numeros: Record<number, StatusNumero> = {};

    documentosNumeros.forEach((documento) => {
      const dados = documento.data();

      const numero =
        typeof dados.numero === "number"
          ? dados.numero
          : Number(documento.id);

      const status = dados.status;

      if (
        Number.isInteger(numero) &&
        numero >= 1 &&
        numero <= TOTAL_NUMEROS &&
        documento.id === String(numero).padStart(3, "0") &&
        (
          status === "disponivel" ||
          status === "reservado" ||
          status === "vendido"
        )
      ) {
        numeros[numero] = status;
      }
    });

    // =========================================
    // VERIFICAR SE TODOS OS NÚMEROS EXISTEM
    // =========================================

    if (Object.keys(numeros).length !== TOTAL_NUMEROS) {
      return res.status(503).json({
        erro: "Os números da campanha ainda estão sendo cadastrados."
      });
    }

    // =========================================
    // CACHE PARA ECONOMIZAR LEITURAS
    // =========================================

    res.setHeader(
      "Cache-Control",
      "public, max-age=0, s-maxage=10, stale-while-revalidate=20"
    );

    // =========================================
    // RETORNAR DADOS DA CAMPANHA
    // =========================================

    return res.status(200).json({
      sucesso: true,

      numeros,

      configuracao: {
        chavePix: configuracao.chavePix ?? "",

        nomeTitular: configuracao.nomeTitular ?? "",

        dataSorteio: configuracao.dataSorteio ?? "",

        quantidadeNumeros: TOTAL_NUMEROS,

        valorNumero: VALOR_NUMERO
      },

      atualizadoEm: new Date().toISOString()
    });

  } catch (erro: unknown) {
    console.error(
      "Erro ao carregar status:",
      erro
    );

    const codigoErro =
      erro instanceof Error
        ? erro.message
        : "";

    if (codigoErro === "CREDENCIAL_NAO_CONFIGURADA") {
      return res.status(500).json({
        erro: "A credencial do servidor não está configurada."
      });
    }

    if (codigoErro === "CREDENCIAL_JSON_INVALIDO") {
      return res.status(500).json({
        erro: "A credencial do servidor está em formato inválido."
      });
    }

    return res.status(500).json({
      erro: "Não foi possível carregar os dados da campanha."
    });
  }
}