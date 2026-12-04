import { useEffect, useState, useRef } from "react";
import type { FormEvent, CSSProperties } from "react";

import {
  onAuthStateChanged,
  signInAnonymously
} from "firebase/auth";

import { auth } from "../firebase";
import "./Home.css";

type StatusNumero =
  | "disponivel"
  | "reservado"
  | "vendido";

const TOTAL_NUMEROS = 200;
const VALOR_NUMERO = 20;
const LIMITE_SELECAO = 20;
const INTERVALO_ATUALIZACAO = 30000;

const PREMIO =
  "Micropigmentação de sobrancelhas com Ayalla Santana";

const NUMERO_WHATSAPP = "557398645777";

const numeros = Array.from(
  { length: TOTAL_NUMEROS },
  (_, i) => i + 1
);

function Home() {

  const [selecionados, setSelecionados] =
    useState<number[]>([]);

  const [statusNumeros, setStatusNumeros] =
    useState<Record<number, StatusNumero>>({});

  const [carregando, setCarregando] = useState(true);
  const [erroBanco, setErroBanco] = useState("");
  const [erroSelecao, setErroSelecao] = useState("");
  const [erroAuth, setErroAuth] = useState("");

  const [mostrarCadastro, setMostrarCadastro] =
    useState(false);

  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [erroFormulario, setErroFormulario] = useState("");

  const [enviandoSolicitacao, setEnviandoSolicitacao] =
    useState(false);

  const [chavePix, setChavePix] = useState("");
  const [nomeTitular, setNomeTitular] = useState("");
  const [dataSorteio, setDataSorteio] = useState("");
  const [mensagemCopia, setMensagemCopia] = useState("");

  const [tentativa, setTentativa] = useState(0);

  const [ultimaAtualizacao, setUltimaAtualizacao] =
    useState<Date | null>(null);

  const enviandoRef = useRef(false);
  const versaoDadosRef = useRef(0);

  // =========================================
  // AUTENTICAÇÃO ANÔNIMA
  // =========================================

  useEffect(() => {

    const cancelar = onAuthStateChanged(
      auth,
      (usuario) => {

        if (usuario) {
          setErroAuth("");
          return;
        }

        signInAnonymously(auth).catch((erro) => {

          console.error(
            "Erro na autenticação anônima:",
            erro
          );

          setErroAuth(
            "Não foi possível iniciar a conexão. Atualize a página."
          );

        });

      }
    );

    return () => cancelar();

  }, []);

  // =========================================
  // SINCRONIZAÇÃO AUTOMÁTICA
  // =========================================

  useEffect(() => {

    let ativo = true;
    let requisicaoEmAndamento = false;

    const controller = new AbortController();

    async function carregarDados() {

      if (
        !ativo ||
        requisicaoEmAndamento ||
        enviandoRef.current
      ) {
        return;
      }

      requisicaoEmAndamento = true;

      const versaoAtual = versaoDadosRef.current;

      try {

        const resposta = await fetch("/api/status", {
          cache: "no-store",
          signal: controller.signal
        });

        const textoResposta = await resposta.text();

        let resultado;

        try {

          resultado = JSON.parse(textoResposta);

        } catch {

          throw new Error(
            "Não foi possível acessar a API. Execute npx vercel dev."
          );

        }

        if (
          !resposta.ok ||
          resultado.sucesso !== true
        ) {

          throw new Error(
            resultado.erro ||
            "Não foi possível carregar os dados."
          );

        }

        if (
          !ativo ||
          enviandoRef.current ||
          versaoAtual !== versaoDadosRef.current
        ) {
          return;
        }

        const novosStatus: Record<number, StatusNumero> =
          {};

        for (
          let numero = 1;
          numero <= TOTAL_NUMEROS;
          numero++
        ) {

          const status = resultado.numeros?.[numero];

          if (
            status === "disponivel" ||
            status === "reservado" ||
            status === "vendido"
          ) {

            novosStatus[numero] = status;

          }

        }

        if (
          Object.keys(novosStatus).length !== TOTAL_NUMEROS
        ) {

          throw new Error(
            "Os números da campanha ainda não foram cadastrados corretamente."
          );

        }

        setStatusNumeros(novosStatus);

        setChavePix(
          resultado.configuracao?.chavePix ?? ""
        );

        setNomeTitular(
          resultado.configuracao?.nomeTitular ?? ""
        );

        setDataSorteio(
          resultado.configuracao?.dataSorteio ?? ""
        );

        setSelecionados((atuais) =>
          atuais.filter(
            (numero) =>
              novosStatus[numero] === "disponivel"
          )
        );

        setErroBanco("");
        setUltimaAtualizacao(new Date());

      } catch (erro) {

        if (
          !ativo ||
          controller.signal.aborted ||
          versaoAtual !== versaoDadosRef.current
        ) {
          return;
        }

        console.error(
          "Erro ao carregar dados:",
          erro
        );

        setErroBanco(
          erro instanceof Error
            ? erro.message
            : "Não foi possível carregar os números."
        );

      } finally {

        requisicaoEmAndamento = false;

        if (ativo) {
          setCarregando(false);
        }

      }

    }

    // CARREGAMENTO INICIAL

    void carregarDados();

    // ATUALIZAÇÃO AUTOMÁTICA A CADA 30 SEGUNDOS

    const intervalo = window.setInterval(() => {

      if (document.visibilityState === "visible") {
        void carregarDados();
      }

    }, INTERVALO_ATUALIZACAO);

    // ATUALIZAÇÃO AO RETORNAR PARA A PÁGINA

    function atualizarAoRetornar() {

      if (document.visibilityState === "visible") {
        void carregarDados();
      }

    }

    document.addEventListener(
      "visibilitychange",
      atualizarAoRetornar
    );

    return () => {

      ativo = false;

      controller.abort();

      window.clearInterval(intervalo);

      document.removeEventListener(
        "visibilitychange",
        atualizarAoRetornar
      );

    };

  }, [tentativa]);

  // =========================================
  // TENTAR NOVAMENTE
  // =========================================

  function atualizarNumeros() {

    if (
      carregando ||
      enviandoSolicitacao
    ) {
      return;
    }

    setCarregando(true);
    setErroBanco("");
    setErroSelecao("");

    setTentativa((atual) => atual + 1);

  }

  // =========================================
  // COPIAR CHAVE PIX
  // =========================================

  async function copiarPix() {

    if (!chavePix) return;

    try {

      await navigator.clipboard.writeText(chavePix);

      setMensagemCopia(
        "Chave PIX copiada!"
      );

    } catch (erro) {

      console.error(erro);

      setMensagemCopia(
        "Não foi possível copiar a chave."
      );

    }

    setTimeout(
      () => setMensagemCopia(""),
      2500
    );

  }

  // =========================================
  // SELECIONAR NÚMEROS
  // =========================================

  function selecionarNumero(numero: number) {

    if (
      carregando ||
      enviandoSolicitacao ||
      erroBanco ||
      erroAuth ||
      numero < 1 ||
      numero > TOTAL_NUMEROS ||
      statusNumeros[numero] !== "disponivel"
    ) {

      return;

    }

    setErroSelecao("");
    setErroFormulario("");

    if (selecionados.includes(numero)) {

      setSelecionados((atuais) =>
        atuais.filter((n) => n !== numero)
      );

      return;

    }

    if (
      selecionados.length >= LIMITE_SELECAO
    ) {

      setErroSelecao(
        `Você pode selecionar no máximo ${LIMITE_SELECAO} números por solicitação.`
      );

      return;

    }

    setSelecionados((atuais) =>
      atuais.length < LIMITE_SELECAO
        ? [...atuais, numero]
        : atuais
    );

  }

  // =========================================
  // FORMATAÇÃO DO WHATSAPP
  // =========================================

  function formatarWhatsApp(valor: string) {

    const digitos = valor
      .replace(/\D/g, "")
      .slice(0, 11);

    if (digitos.length <= 2) {

      return digitos.length
        ? `(${digitos}`
        : "";

    }

    if (digitos.length <= 7) {

      return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;

    }

    if (digitos.length <= 10) {

      return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;

    }

    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;

  }

  // =========================================
  // FORMATAÇÃO DE VALORES
  // =========================================

  function formatarMoeda(valor: number) {

    return valor.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });

  }

  // =========================================
  // REGISTRAR SOLICITAÇÃO
  // =========================================

  async function avancarCadastro(
    e: FormEvent<HTMLFormElement>
  ) {

    e.preventDefault();

    if (
      enviandoRef.current ||
      enviandoSolicitacao ||
      carregando ||
      erroBanco ||
      erroAuth
    ) {

      return;

    }

    setErroFormulario("");

    const nomeLimpo = nome
      .trim()
      .replace(/\s+/g, " ");

    const telefoneLimpo =
      whatsapp.replace(/\D/g, "");

    const numerosSelecionados =
      [...selecionados].sort((a, b) => a - b);

    // VALIDAR NOME

    if (
      nomeLimpo.length < 3 ||
      nomeLimpo.length > 100 ||
      nomeLimpo.split(" ").length < 2
    ) {

      setErroFormulario(
        "Digite seu nome e sobrenome."
      );

      return;

    }

    // VALIDAR WHATSAPP

    if (
      telefoneLimpo.length !== 10 &&
      telefoneLimpo.length !== 11
    ) {

      setErroFormulario(
        "Digite um WhatsApp válido com DDD."
      );

      return;

    }

    // VALIDAR QUANTIDADE

    if (numerosSelecionados.length === 0) {

      setErroFormulario(
        "Selecione pelo menos um número."
      );

      return;

    }

    if (
      numerosSelecionados.length > LIMITE_SELECAO
    ) {

      setErroFormulario(
        `Você pode selecionar no máximo ${LIMITE_SELECAO} números por solicitação.`
      );

      return;

    }

    // VALIDAR DISPONIBILIDADE

    const todosDisponiveis =
      numerosSelecionados.every(
        (numero) =>
          Number.isInteger(numero) &&
          numero >= 1 &&
          numero <= TOTAL_NUMEROS &&
          statusNumeros[numero] === "disponivel"
      );

    if (!todosDisponiveis) {

      setErroFormulario(
        "Um ou mais números não estão mais disponíveis. Atualize sua seleção."
      );

      return;

    }

    const listaNumeros = numerosSelecionados
      .map((numero) =>
        String(numero).padStart(3, "0")
      )
      .join(", ");

    const valorTotal =
      numerosSelecionados.length * VALOR_NUMERO;

    // MENSAGEM DO WHATSAPP

    const mensagem = [

      "Olá! Gostaria de participar da rifa beneficente em prol de Alane Carvalho.",

      "",

      `Prêmio: ${PREMIO}`,

      "",

      `Nome: ${nomeLimpo}`,
      `WhatsApp: ${whatsapp}`,
      `Números escolhidos: ${listaNumeros}`,
      `Quantidade: ${numerosSelecionados.length}`,
      `Valor total: ${formatarMoeda(valorTotal)}`,

      "",

      "Gostaria de confirmar minha participação."

    ].join("\n");

    const link =
      `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(mensagem)}`;

    enviandoRef.current = true;
    versaoDadosRef.current += 1;

    setEnviandoSolicitacao(true);

    const janelaWhatsApp = window.open(
      "about:blank",
      "_blank"
    );

    if (janelaWhatsApp) {

      janelaWhatsApp.opener = null;

    }

    try {

      const usuario =
        auth.currentUser ??
        (await signInAnonymously(auth)).user;

      const token = await usuario.getIdToken();

      const resposta = await fetch("/api/reservas", {

        method: "POST",

        headers: {

          "Content-Type": "application/json",

          Authorization: `Bearer ${token}`

        },

        body: JSON.stringify({

          nome: nomeLimpo,

          whatsapp: telefoneLimpo,

          numeros: numerosSelecionados

        })

      });

      const textoResposta =
        await resposta.text();

      let resultado: {

        erro?: string;
        mensagem?: string;
        sucesso?: boolean;

      } = {};

      try {

        resultado = textoResposta
          ? JSON.parse(textoResposta)
          : {};

      } catch {

        throw new Error(
          "O servidor retornou uma resposta inválida."
        );

      }

      if (
        !resposta.ok ||
        resultado.sucesso !== true
      ) {

        throw new Error(
          resultado.erro ||
          "Não foi possível registrar a solicitação."
        );

      }

      // ATUALIZAR NÚMEROS RESERVADOS NA TELA

      setStatusNumeros((atuais) => {

        const atualizados = { ...atuais };

        for (
          const numero of numerosSelecionados
        ) {

          atualizados[numero] = "reservado";

        }

        return atualizados;

      });

      setSelecionados([]);
      setMostrarCadastro(false);
      setNome("");
      setWhatsapp("");
      setErroSelecao("");

      // ABRIR WHATSAPP

      if (
        janelaWhatsApp &&
        !janelaWhatsApp.closed
      ) {

        janelaWhatsApp.location.href = link;

      } else {

        window.location.href = link;

      }

    } catch (erro) {

      console.error(
        "Erro ao registrar solicitação:",
        erro
      );

      if (
        janelaWhatsApp &&
        !janelaWhatsApp.closed
      ) {

        janelaWhatsApp.close();

      }

      setErroFormulario(
        erro instanceof Error
          ? erro.message
          : "Não foi possível registrar sua solicitação. Tente novamente."
      );

    } finally {

      enviandoRef.current = false;

      setEnviandoSolicitacao(false);

    }

  }

  // =========================================
  // RESUMO DA CAMPANHA
  // =========================================

  const total =
    selecionados.length * VALOR_NUMERO;

  const listaSelecionados = [...selecionados]
    .sort((a, b) => a - b)
    .map((numero) =>
      String(numero).padStart(3, "0")
    )
    .join(", ");

  const quantidadeDisponiveis = Object.values(
    statusNumeros
  ).filter(
    (status) => status === "disponivel"
  ).length;

  const quantidadeReservados = Object.values(
    statusNumeros
  ).filter(
    (status) => status === "reservado"
  ).length;

  const quantidadeVendidos = Object.values(
    statusNumeros
  ).filter(
    (status) => status === "vendido"
  ).length;

  const dadosCarregados =
    !carregando &&
    !erroBanco &&
    Object.keys(statusNumeros).length === TOTAL_NUMEROS;

  return (

    <main className="rifa-page">

      {/* =====================================
          CABEÇALHO
      ===================================== */}

      <header className="rifa-header">

        <div className="brand">

          Beleza

          <span>& Solidariedade</span>

        </div>

        <a href="#numeros">

          ESCOLHER NÚMEROS

        </a>

      </header>

      {/* =====================================
          NOVO BANNER PRINCIPAL
      ===================================== */}

      <section className="hero">

        <div className="hero-image">

          <img

            src="/micropigmentacao.webp"

            alt="Procedimento de micropigmentação de sobrancelhas"

            width={1024}

            height={1024}

            fetchPriority="high"

          />

          <div className="hero-content">

            <span className="eyebrow">

              BELEZA E SOLIDARIEDADE

            </span>

            <h1>

              Beleza que transforma

              <br />

              <span>vidas!</span>

            </h1>

            <p>

              Concorra a uma micropigmentação de
              sobrancelhas com Ayalla Santana e
              contribua com a campanha beneficente
              em prol de Alane Carvalho.

            </p>

            <a

              href="#numeros"

              className="gold-button"

            >

              ESCOLHER MEUS NÚMEROS

            </a>

          </div>

        </div>

      </section>

      {/* =====================================
          CAMPANHA BENEFICENTE
      ===================================== */}

      <section className="solidarity-section">

        <span className="eyebrow">

          UMA CAMPANHA DE SOLIDARIEDADE

        </span>

        <h2>

          Uma corrente de solidariedade pela vida!

        </h2>

        <p>

          Esta campanha é realizada em prol de{" "}

          <strong>

            Alane Carvalho

          </strong>

          , que está enfrentando vários problemas
          de saúde. Neste momento, cada gesto de
          apoio, carinho e esperança faz a diferença.
          Vamos juntos fortalecer essa corrente de
          solidariedade!

        </p>

        <div className="solidarity-message">

          Por Alane Carvalho. Pela vida. Pela esperança.

        </div>

      </section>

      {/* =====================================
          INFORMAÇÕES DO PRÊMIO
      ===================================== */}

      <section className="prize-info">

        <div>

          <span>PRÊMIO</span>

          <strong>

            Micropigmentação de sobrancelhas

          </strong>

        </div>

        <div>

          <span>PROFISSIONAL</span>

          <strong>

            Ayalla Santana

          </strong>

        </div>

        <div>

          <span>VALOR POR NÚMERO</span>

          <strong>

            {formatarMoeda(VALOR_NUMERO)}

          </strong>

        </div>

        <div>

          <span>DATA DO SORTEIO</span>

          <strong>

            {dataSorteio

              ? new Date(
                  dataSorteio + "T12:00:00"
                ).toLocaleDateString("pt-BR")

              : "Data a definir"}

          </strong>

        </div>

      </section>

      {/* =====================================
          ESCOLHA DOS NÚMEROS
      ===================================== */}

      <section

        className="numbers-section"

        id="numeros"

      >

        <span className="eyebrow">

          SUA SOLIDARIEDADE FAZ A DIFERENÇA

        </span>

        <h2>

          Escolha seus números da sorte

        </h2>

        <p>

          São 200 números, de 001 a 200,
          por apenas R$ 20,00 cada.

        </p>

        {/* =====================================
            RESUMO DA DISPONIBILIDADE
        ===================================== */}

        {dadosCarregados && (

          <div

            style={{

              display: "grid",

              gridTemplateColumns:
                "repeat(3, minmax(0, 1fr))",

              gap: 10,

              maxWidth: 900,

              margin: "25px auto"

            }}

          >

            <div style={estiloIndicador}>

              <span

                style={{

                  color: "#79666d",

                  fontSize: 11

                }}

              >

                DISPONÍVEIS

              </span>

              <strong

                style={{

                  color: "#347653",

                  fontSize: 28

                }}

              >

                {quantidadeDisponiveis}

              </strong>

            </div>

            <div style={estiloIndicador}>

              <span

                style={{

                  color: "#79666d",

                  fontSize: 11

                }}

              >

                RESERVADOS

              </span>

              <strong

                style={{

                  color: "#a16c2d",

                  fontSize: 28

                }}

              >

                {quantidadeReservados}

              </strong>

            </div>

            <div style={estiloIndicador}>

              <span

                style={{

                  color: "#79666d",

                  fontSize: 11

                }}

              >

                VENDIDOS

              </span>

              <strong

                style={{

                  color: "#b34d60",

                  fontSize: 28

                }}

              >

                {quantidadeVendidos}

              </strong>

            </div>

          </div>

        )}

        {/* =====================================
            SINCRONIZAÇÃO AUTOMÁTICA
        ===================================== */}

        {dadosCarregados && ultimaAtualizacao && (

          <div

            style={{

              display: "flex",

              justifyContent: "center",

              alignItems: "center",

              flexWrap: "wrap",

              gap: 8,

              color: "#347653",

              fontSize: 11,

              margin: "15px auto",

              fontWeight: 500

            }}

          >

            <span

              style={{

                width: 8,

                height: 8,

                background: "#347653",

                borderRadius: "50%",

                boxShadow:
                  "0 0 0 4px rgba(52,118,83,.12)"

              }}

            />

            Atualização automática ativa

            <span style={{ color: "#79666d" }}>

              • {ultimaAtualizacao.toLocaleTimeString(
                "pt-BR"
              )}

            </span>

          </div>

        )}

        {/* =====================================
            LEGENDA DOS NÚMEROS
        ===================================== */}

        <div className="legend">

          <span>

            <i className="available" />

            Disponível

          </span>

          <span>

            <i

              className="selected"

              style={{

                background: "#733c50",

                border: "2px solid #542738",

                boxShadow: "0 0 0 2px #dba8b8",

                display: "inline-flex",

                justifyContent: "center",

                alignItems: "center",

                color: "#ffffff",

                fontSize: 10,

                fontStyle: "normal"

              }}

            >

              ✓

            </i>

            Selecionado

          </span>

          <span>

            <i className="unavailable" />

            Indisponível

          </span>

        </div>

        <p

          style={{

            color: "#79666d",

            fontSize: 13

          }}

        >

          A disponibilidade é confirmada novamente
          no momento do registro da solicitação.

        </p>

        {/* =====================================
            CARREGAMENTO
        ===================================== */}

        {carregando && (

          <p

            style={{

              color: "#733c50",

              padding: 15

            }}

          >

            Carregando disponibilidade dos números...

          </p>

        )}

        {/* =====================================
            ERRO DE CONEXÃO
        ===================================== */}

        {(erroBanco || erroAuth) && (

          <div

            role="alert"

            style={{

              maxWidth: 900,

              margin: "20px auto",

              padding: 20,

              background: "#fff0f1",

              border: "1px solid #e4b7c0",

              borderRadius: 16

            }}

          >

            <p

              style={{

                color: "#9b3f50",

                fontSize: 14,

                lineHeight: 1.6

              }}

            >

              {erroBanco || erroAuth}

            </p>

            <button

              type="button"

              className="gold-button"

              onClick={() => {

                if (erroAuth) {

                  window.location.reload();

                } else {

                  atualizarNumeros();

                }

              }}

              disabled={carregando}

            >

              TENTAR NOVAMENTE

            </button>

          </div>

        )}

        {/* =====================================
            ERRO DE SELEÇÃO
        ===================================== */}

        {erroSelecao && (

          <p

            role="alert"

            style={{

              color: "#b34d60",

              fontSize: 14

            }}

          >

            {erroSelecao}

          </p>

        )}

        {/* =====================================
            GRADE DOS 200 NÚMEROS
        ===================================== */}

        <div className="numbers-grid">

          {numeros.map((numero) => {

            const status = statusNumeros[numero];

            const ativo =
              dadosCarregados &&
              selecionados.includes(numero);

            const indisponivel =
              dadosCarregados &&
              (
                status === "vendido" ||
                status === "reservado"
              );

            const desconhecido =
              !dadosCarregados ||
              status === undefined;

            return (

              <button

                type="button"

                key={numero}

                className={`number ${
                  ativo
                    ? "number-selected"
                    : indisponivel
                      ? "number-unavailable"
                      : ""
                }`}

                style={
                  desconhecido

                    ? {

                        background: "#f0e9e7",

                        color: "#9c8d91",

                        border: "1px solid #eadbd7",

                        opacity: 0.55,

                        cursor: "not-allowed",

                        textDecoration: "none"

                      }

                    : undefined
                }

                onClick={() =>
                  selecionarNumero(numero)
                }

                disabled={

                  desconhecido ||

                  indisponivel ||

                  carregando ||

                  enviandoSolicitacao ||

                  !!erroBanco ||

                  !!erroAuth

                }

                aria-pressed={ativo}

                title={

                  desconhecido

                    ? "Aguardando confirmação de disponibilidade"

                    : ativo

                      ? "Número selecionado. Clique para remover."

                      : status === "vendido"

                        ? "Número vendido"

                        : status === "reservado"

                          ? "Número reservado"

                          : "Número disponível"

                }

              >

                {/* INDICADOR DE SELEÇÃO */}

                {ativo && (

                  <span

                    className="number-check"

                    aria-hidden="true"

                  >

                    ✓

                  </span>

                )}

                {String(numero).padStart(3, "0")}

              </button>

            );

          })}

        </div>

        {/* =====================================
            RESUMO DA SELEÇÃO
        ===================================== */}

        <div className="selection-summary">

          <div>

            <span>

              Números selecionados

            </span>

            <strong>

              {selecionados.length}

            </strong>

            {selecionados.length > 0 && (

              <span className="selected-list">

                {listaSelecionados}

              </span>

            )}

          </div>

          <div>

            <span>

              Valor total

            </span>

            <strong>

              {formatarMoeda(total)}

            </strong>

          </div>

          <button

            type="button"

            className="gold-button"

            disabled={

              selecionados.length === 0 ||

              enviandoSolicitacao ||

              carregando ||

              !!erroBanco ||

              !!erroAuth

            }

            onClick={() => {

              setErroFormulario("");

              setMostrarCadastro(true);

              setTimeout(() => {

                document

                  .getElementById("cadastro")

                  ?.scrollIntoView({

                    behavior: "smooth"

                  });

              }, 100);

            }}

          >

            CONTINUAR

          </button>

        </div>

        {/* LIMPAR SELEÇÃO */}

        {selecionados.length > 0 && (

          <button

            type="button"

            disabled={enviandoSolicitacao}

            onClick={() => {

              setSelecionados([]);

              setErroSelecao("");

              setErroFormulario("");

              setMostrarCadastro(false);

            }}

            style={{

              marginTop: 18,

              padding: "8px 15px",

              background: "transparent",

              border: "none",

              color: "#733c50",

              fontSize: 12,

              fontWeight: 500,

              textDecoration: "underline",

              cursor: enviandoSolicitacao
                ? "not-allowed"
                : "pointer"

            }}

          >

            Limpar seleção

          </button>

        )}

      </section>

      {/* =====================================
          DADOS DO PARTICIPANTE
      ===================================== */}

      {mostrarCadastro && (

        <section

          className="numbers-section"

          id="cadastro"

        >

          <span className="eyebrow">

            QUASE LÁ!

          </span>

          <h2>

            Finalize sua participação

          </h2>

          <p>

            Confira os números escolhidos e
            informe seus dados.

          </p>

          <div className="selection-summary">

            <div>

              <span>

                Números escolhidos

              </span>

              <strong>

                {listaSelecionados || "Nenhum"}

              </strong>

            </div>

            <div>

              <span>

                Quantidade

              </span>

              <strong>

                {selecionados.length}

              </strong>

            </div>

            <div>

              <span>

                Valor total

              </span>

              <strong>

                {formatarMoeda(total)}

              </strong>

            </div>

          </div>

          <div

            style={{

              display: "grid",

              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",

              gap: 25,

              maxWidth: 950,

              margin: "30px auto",

              alignItems: "stretch"

            }}

          >

            {/* =====================================
                FORMULÁRIO
            ===================================== */}

            <form

              onSubmit={avancarCadastro}

              style={{

                display: "grid",

                alignContent: "start",

                gap: 15,

                textAlign: "left",

                background: "#ffffff",

                border: "1px solid #eadbd7",

                borderRadius: 22,

                padding: 25

              }}

            >

              <h3

                style={{

                  margin: "0 0 8px",

                  color: "#733c50"

                }}

              >

                Seus dados

              </h3>

              <label>

                Nome completo

                <input

                  type="text"

                  value={nome}

                  onChange={(e) =>
                    setNome(e.target.value)
                  }

                  placeholder="Digite seu nome completo"

                  autoComplete="name"

                  maxLength={100}

                  required

                  style={estiloCampo}

                  disabled={enviandoSolicitacao}

                />

              </label>

              <label>

                WhatsApp

                <input

                  type="tel"

                  value={whatsapp}

                  onChange={(e) =>

                    setWhatsapp(
                      formatarWhatsApp(e.target.value)
                    )

                  }

                  placeholder="(00) 00000-0000"

                  autoComplete="tel"

                  inputMode="numeric"

                  maxLength={15}

                  required

                  style={estiloCampo}

                  disabled={enviandoSolicitacao}

                />

              </label>

              {erroFormulario && (

                <p

                  role="alert"

                  style={{

                    color: "#b34d60",

                    fontSize: 14,

                    margin: 0

                  }}

                >

                  {erroFormulario}

                </p>

              )}

              <button

                type="submit"

                className="gold-button"

                disabled={

                  enviandoSolicitacao ||

                  carregando ||

                  !!erroBanco ||

                  !!erroAuth ||

                  selecionados.length === 0

                }

              >

                {enviandoSolicitacao

                  ? "REGISTRANDO SOLICITAÇÃO..."

                  : "AVANÇAR PARA O WHATSAPP"}

              </button>

              <button

                type="button"

                className="gold-button"

                onClick={() => {

                  setMostrarCadastro(false);

                  document

                    .getElementById("numeros")

                    ?.scrollIntoView({

                      behavior: "smooth"

                    });

                }}

                disabled={enviandoSolicitacao}

              >

                VOLTAR AOS NÚMEROS

              </button>

            </form>

            {/* =====================================
                DADOS PIX
            ===================================== */}

            <div

              style={{

                background: "#ffffff",

                border: "1px solid #eadbd7",

                borderRadius: 22,

                padding: 25,

                textAlign: "left"

              }}

            >

              <span className="eyebrow">

                DADOS PIX

              </span>

              <h3

                style={{

                  marginTop: 10,

                  color: "#733c50"

                }}

              >

                Chave PIX

              </h3>

              <p

                style={{

                  color: "#79666d",

                  fontSize: 14

                }}

              >

                Registre sua solicitação e confirme
                a reserva antes de realizar o pagamento.

              </p>

              <label

                style={{

                  display: "block",

                  marginTop: 22

                }}

              >

                Nome da titular

                <input

                  type="text"

                  value={

                    nomeTitular ||

                    "Não configurado"

                  }

                  readOnly

                  style={estiloCampo}

                />

              </label>

              <label

                style={{

                  display: "block",

                  marginTop: 18

                }}

              >

                Chave PIX

                <input

                  type="text"

                  value={

                    chavePix ||

                    "Não configurada"

                  }

                  readOnly

                  style={{

                    ...estiloCampo,

                    color: "#733c50",

                    fontWeight: 600

                  }}

                />

              </label>

              <button

                type="button"

                onClick={copiarPix}

                disabled={

                  !chavePix ||

                  carregando ||

                  !!erroBanco

                }

                className="gold-button"

                style={{

                  width: "100%",

                  marginTop: 15

                }}

              >

                COPIAR CHAVE PIX

              </button>

              {mensagemCopia && (

                <p

                  role="status"

                  style={{

                    color: "#347653",

                    fontSize: 13,

                    marginTop: 12

                  }}

                >

                  {mensagemCopia}

                </p>

              )}

            </div>

          </div>

        </section>

      )}

      {/* =====================================
          NOVO RODAPÉ
      ===================================== */}

      <footer className="rifa-footer">

        <strong>

          Beleza & Solidariedade

        </strong>

        <p>

          Rifa beneficente em prol de Alane Carvalho.

        </p>

        <p>

          Micropigmentação de sobrancelhas
          com Ayalla Santana.

        </p>

        <p

          style={{

            color: "#e8c8bd",

            fontWeight: 600

          }}

        >

          Por Alane Carvalho. Pela vida. Pela esperança.

        </p>

        <a

          href="/login"

          className="admin-access"

        >

          Acesso administrativo

        </a>

      </footer>

    </main>

  );

}

// =========================================
// ESTILO DOS CAMPOS
// =========================================

const estiloCampo: CSSProperties = {

  display: "block",

  width: "100%",

  padding: "14px",

  marginTop: "8px",

  background: "#fdf9f8",

  color: "#392a30",

  border: "1px solid #eadbd7",

  borderRadius: "12px",

  fontSize: "15px",

  boxSizing: "border-box"

};

// =========================================
// ESTILO DOS INDICADORES
// =========================================

const estiloIndicador: CSSProperties = {

  display: "flex",

  flexDirection: "column",

  alignItems: "center",

  justifyContent: "center",

  gap: 10,

  padding: "20px 8px",

  background: "#ffffff",

  border: "1px solid #eadbd7",

  borderRadius: 18

};

export default Home;