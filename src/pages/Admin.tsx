import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties
} from "react";

import {
  doc,
  writeBatch,
  getDoc,
  getDocs,
  collection,
  updateDoc,
  query,
  orderBy,
  setDoc
} from "firebase/firestore";

import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { auth, db } from "../firebase";

// =====================================
// TIPAGENS
// =====================================

type StatusNumero =
  | "disponivel"
  | "reservado"
  | "vendido";

type Numero = {
  id: string;
  numero: number;
  status: StatusNumero;
};

type Configuracao = {
  chavePix: string;
  nomeTitular: string;
  valorNumero: number;
  quantidadeNumeros: number;
  prazoReserva: number;
  dataSorteio: string;
};

type StatusReserva =
  | "pendente"
  | "confirmado"
  | "negado"
  | "expirado";

type Reserva = {
  id: string;
  nome: string;
  whatsapp: string;
  numeros: number[];
  quantidade: number;
  valorTotal: number;
  status: StatusReserva;
  criadoEm?: Date | null;
};

// =====================================
// CONFIGURAÇÕES FIXAS
// =====================================

const TOTAL_NUMEROS = 200;
const VALOR_NUMERO = 20;

const CHAVE_CACHE = "rifa-ayalla-admin-cache-v1";

const configuracaoInicial: Configuracao = {
  chavePix: "",
  nomeTitular: "",
  valorNumero: VALOR_NUMERO,
  quantidadeNumeros: TOTAL_NUMEROS,
  prazoReserva: 30,
  dataSorteio: ""
};

// =====================================
// IDENTIDADE VISUAL
// =====================================

const cores = {
  fundo: "#fdf7f4",
  branco: "#ffffff",
  rose: "#e8c8bd",
  rosa: "#ad6579",
  bordo: "#733c50",
  bordoEscuro: "#542738",
  texto: "#392a30",
  secundario: "#79666d",
  borda: "#eadbd7",
  verde: "#347653",
  amarelo: "#a16c2d",
  vermelho: "#b34d60",
  cinza: "#81757a"
};

const estiloCampo: CSSProperties = {
  width: "100%",
  minHeight: 48,
  padding: "13px 15px",
  marginTop: 8,
  background: "#fdf9f8",
  color: cores.texto,
  border: `1px solid ${cores.borda}`,
  borderRadius: 12,
  fontSize: 14,
  boxSizing: "border-box"
};

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

function Admin() {

  const navegar = useNavigate();

  const [carregando, setCarregando] =
    useState(false);

  const [mensagem, setMensagem] =
    useState("");

  const [numeros, setNumeros] =
    useState<Numero[]>([]);

  const [atualizando, setAtualizando] =
    useState<string | null>(null);

  const [configuracao, setConfiguracao] =
    useState<Configuracao>(configuracaoInicial);

  const [carregandoConfig, setCarregandoConfig] =
    useState(true);

  const [salvandoConfig, setSalvandoConfig] =
    useState(false);

  const [reservas, setReservas] =
    useState<Reserva[]>([]);

  const [carregandoReservas, setCarregandoReservas] =
    useState(true);

  const [processandoReserva, setProcessandoReserva] =
    useState<string | null>(null);

  const [busca, setBusca] =
    useState("");

  const [carregandoDados, setCarregandoDados] =
    useState(false);

  const [cacheInicializado, setCacheInicializado] =
    useState(false);

  const [ultimaAtualizacao, setUltimaAtualizacao] =
    useState("");

  const [filtroReserva, setFiltroReserva] =
    useState<StatusReserva | "todos">("todos");

  const [filtroNumero, setFiltroNumero] =
    useState<StatusNumero | "todos">("todos");

  const [buscaNumero, setBuscaNumero] =
    useState("");

  const [saindo, setSaindo] =
    useState(false);

  const ocupado =
    carregando ||
    carregandoDados ||
    salvandoConfig ||
    !!atualizando ||
    !!processandoReserva ||
    saindo;

  // =====================================
  // SALVAR CACHE LOCAL
  // =====================================

  useEffect(() => {

    if (!cacheInicializado || saindo) return;

    try {

      localStorage.setItem(
        CHAVE_CACHE,
        JSON.stringify({
          numeros,
          configuracao,
          reservas,
          ultimaAtualizacao
        })
      );

    } catch (erro) {

      console.error(
        "Erro ao salvar cache:",
        erro
      );

    }

  }, [
    numeros,
    configuracao,
    reservas,
    ultimaAtualizacao,
    cacheInicializado,
    saindo
  ]);

  // =====================================
  // RECUPERAR CACHE
  // =====================================

  useEffect(() => {

    try {

      const cache =
        localStorage.getItem(CHAVE_CACHE);

      if (cache) {

        const dados = JSON.parse(cache);

        if (Array.isArray(dados.numeros)) {

          setNumeros(
            dados.numeros.filter(
              (item: Numero) =>
                item.numero >= 1 &&
                item.numero <= TOTAL_NUMEROS
            )
          );

        }

        if (dados.configuracao) {

          setConfiguracao({
            ...configuracaoInicial,
            ...dados.configuracao,
            quantidadeNumeros: TOTAL_NUMEROS,
            valorNumero: VALOR_NUMERO
          });

        }

        if (Array.isArray(dados.reservas)) {

          setReservas(
            dados.reservas.map(
              (reserva: Reserva) => ({
                ...reserva,
                criadoEm: reserva.criadoEm
                  ? new Date(reserva.criadoEm)
                  : null
              })
            )
          );

        }

        setUltimaAtualizacao(
          dados.ultimaAtualizacao ?? ""
        );

        setCarregandoConfig(false);
        setCarregandoReservas(false);

      } else {

        void carregarDadosFirebase();

      }

    } catch (erro) {

      console.error(
        "Erro ao recuperar cache:",
        erro
      );

      void carregarDadosFirebase();

    } finally {

      setCacheInicializado(true);

    }

  }, []);

  // =====================================
  // CARREGAR DADOS DO FIREBASE
  // =====================================

  async function carregarDadosFirebase() {

    if (ocupado) return;

    try {

      setCarregandoDados(true);
      setMensagem("");

      const resultados =
        await Promise.allSettled([

          getDocs(
            query(
              collection(db, "numeros"),
              orderBy("numero")
            )
          ),

          getDoc(
            doc(db, "configuracoes", "campanha")
          ),

          getDocs(
            query(
              collection(db, "reservas"),
              orderBy("criadoEm", "desc")
            )
          )

        ]);

      let quantidadeSucesso = 0;

      // =====================================
      // NÚMEROS
      // =====================================

      if (resultados[0].status === "fulfilled") {

        const lista: Numero[] =
          resultados[0].value.docs
            .map((documento) => {

              const dados = documento.data();

              return {
                id: documento.id,
                numero: dados.numero,
                status: dados.status
              };

            })
            .filter(
              (item) =>
                item.numero >= 1 &&
                item.numero <= TOTAL_NUMEROS
            );

        setNumeros(lista);

        quantidadeSucesso++;

      } else {

        console.error(
          "Erro ao carregar números:",
          resultados[0].reason
        );

      }

      // =====================================
      // CONFIGURAÇÕES
      // =====================================

      if (resultados[1].status === "fulfilled") {

        const documento =
          resultados[1].value;

        if (documento.exists()) {

          const dados = documento.data();

          setConfiguracao({

            chavePix: dados.chavePix ?? "",

            nomeTitular: dados.nomeTitular ?? "",

            valorNumero: VALOR_NUMERO,

            quantidadeNumeros: TOTAL_NUMEROS,

            prazoReserva: dados.prazoReserva ?? 30,

            dataSorteio: dados.dataSorteio ?? ""

          });

        } else {

          setConfiguracao(configuracaoInicial);

        }

        setCarregandoConfig(false);

        quantidadeSucesso++;

      } else {

        console.error(
          "Erro ao carregar configurações:",
          resultados[1].reason
        );

      }

      // =====================================
      // RESERVAS
      // =====================================

      if (resultados[2].status === "fulfilled") {

        const lista: Reserva[] =
          resultados[2].value.docs.map(
            (documento) => {

              const dados = documento.data();

              return {

                id: documento.id,

                nome: dados.nome ?? "",

                whatsapp: dados.whatsapp ?? "",

                numeros: Array.isArray(dados.numeros)
                  ? dados.numeros
                  : [],

                quantidade: dados.quantidade ?? 0,

                valorTotal: dados.valorTotal ?? 0,

                status: dados.status ?? "pendente",

                criadoEm: dados.criadoEm?.toDate
                  ? dados.criadoEm.toDate()
                  : null

              };

            }
          );

        setReservas(lista);

        setCarregandoReservas(false);

        quantidadeSucesso++;

      } else {

        console.error(
          "Erro ao carregar reservas:",
          resultados[2].reason
        );

      }

      if (quantidadeSucesso === 3) {

        setUltimaAtualizacao(
          new Date().toLocaleString("pt-BR")
        );

        setMensagem(
          "Dados atualizados com sucesso!"
        );

      } else {

        setMensagem(
          "Alguns dados não puderam ser atualizados. O cache anterior dos dados que falharam foi preservado."
        );

      }

    } catch (erro) {

      console.error(
        "Erro ao atualizar dados:",
        erro
      );

      setMensagem(
        "Não foi possível atualizar os dados."
      );

    } finally {

      setCarregandoDados(false);

    }

  }

  // =====================================
  // CRIAR OS 200 NÚMEROS
  // =====================================

  async function criarNumeros() {

    if (ocupado) return;

    try {

      setCarregando(true);
      setMensagem("");

      const existentesSnapshot =
        await getDocs(
          collection(db, "numeros")
        );

      const existentes = new Set(
        existentesSnapshot.docs.map(
          (documento) => documento.id
        )
      );

      const faltantes: number[] = [];

      for (
        let numero = 1;
        numero <= TOTAL_NUMEROS;
        numero++
      ) {

        const id =
          String(numero).padStart(3, "0");

        if (!existentes.has(id)) {

          faltantes.push(numero);

        }

      }

      if (faltantes.length === 0) {

        setMensagem(
          "Os 200 números já estão cadastrados. Nenhum documento foi alterado."
        );

        return;

      }

      const batch = writeBatch(db);

      for (const numero of faltantes) {

        const id =
          String(numero).padStart(3, "0");

        batch.set(
          doc(db, "numeros", id),
          {

            numero,

            status: "disponivel",

            reservaId: null,

            participanteId: null,

            criadoEm: new Date(),

            atualizadoEm: new Date()

          }
        );

      }

      batch.set(
        doc(db, "configuracoes", "campanha"),
        {

          quantidadeNumeros: TOTAL_NUMEROS,

          valorNumero: VALOR_NUMERO

        },
        { merge: true }
      );

      await batch.commit();

      const numerosExistentes: Numero[] =
        existentesSnapshot.docs
          .map((documento) => {

            const dados = documento.data();

            return {
              id: documento.id,
              numero: dados.numero,
              status: dados.status
            };

          })
          .filter(
            (item) =>
              item.numero >= 1 &&
              item.numero <= TOTAL_NUMEROS
          );

      setNumeros(
        [

          ...numerosExistentes,

          ...faltantes.map(
            (numero): Numero => ({

              id: String(numero).padStart(3, "0"),

              numero,

              status: "disponivel"

            })
          )

        ].sort((a, b) => a.numero - b.numero)
      );

      setMensagem(
        `${faltantes.length} números cadastrados com sucesso. Os existentes foram preservados.`
      );

    } catch (erro) {

      console.error(
        "Erro ao cadastrar números:",
        erro
      );

      setMensagem(
        "Erro ao cadastrar números. Verifique o Firebase."
      );

    } finally {

      setCarregando(false);

    }

  }

  // =====================================
  // ALTERAR STATUS MANUALMENTE
  // =====================================

  async function alterarStatus(
    id: string,
    status: StatusNumero
  ) {

    if (ocupado) return;

    const numeroAtual =
      numeros.find((item) => item.id === id);

    if (
      !numeroAtual ||
      numeroAtual.status === status
    ) {

      return;

    }

    const confirmacao = window.confirm(
      `Deseja alterar o número ${id} para ${status}? Esta alteração manual não modifica a solicitação vinculada.`
    );

    if (!confirmacao) return;

    try {

      setAtualizando(id);
      setMensagem("");

      await updateDoc(
        doc(db, "numeros", id),
        {

          status,

          atualizadoEm: new Date()

        }
      );

      setNumeros((atuais) =>
        atuais.map((numero) =>
          numero.id === id
            ? { ...numero, status }
            : numero
        )
      );

      setMensagem(
        `Número ${id} atualizado com sucesso.`
      );

    } catch (erro) {

      console.error(erro);

      setMensagem(
        `Erro ao atualizar o número ${id}.`
      );

    } finally {

      setAtualizando(null);

    }

  }

  // =====================================
  // ATUALIZAR CONFIGURAÇÕES
  // =====================================

  function atualizarConfiguracao(
    campo: keyof Configuracao,
    valor: string
  ) {

    setConfiguracao((atual) => ({

      ...atual,

      [campo]:
        campo === "prazoReserva"
          ? Number(valor)
          : valor

    }));

  }

  // =====================================
  // SALVAR CONFIGURAÇÕES
  // =====================================

  async function salvarConfiguracoes() {

    if (ocupado) return;

    try {

      setSalvandoConfig(true);
      setMensagem("");

      if (
        !configuracao.chavePix.trim() ||
        !configuracao.nomeTitular.trim()
      ) {

        setMensagem(
          "Preencha a chave PIX e o nome da titular."
        );

        return;

      }

      if (
        !Number.isInteger(configuracao.prazoReserva) ||
        configuracao.prazoReserva <= 0
      ) {

        setMensagem(
          "Informe um prazo de reserva válido."
        );

        return;

      }

      await setDoc(

        doc(db, "configuracoes", "campanha"),

        {

          chavePix: configuracao.chavePix.trim(),

          nomeTitular: configuracao.nomeTitular.trim(),

          valorNumero: VALOR_NUMERO,

          quantidadeNumeros: TOTAL_NUMEROS,

          prazoReserva: configuracao.prazoReserva,

          dataSorteio: configuracao.dataSorteio

        },

        { merge: true }

      );

      setConfiguracao((atual) => ({

        ...atual,

        chavePix: atual.chavePix.trim(),

        nomeTitular: atual.nomeTitular.trim(),

        valorNumero: VALOR_NUMERO,

        quantidadeNumeros: TOTAL_NUMEROS

      }));

      setMensagem(
        "Configurações salvas com sucesso!"
      );

    } catch (erro) {

      console.error(erro);

      setMensagem(
        "Erro ao salvar as configurações."
      );

    } finally {

      setSalvandoConfig(false);

    }

  }

  // =====================================
  // PROCESSAR SOLICITAÇÕES
  // =====================================

  async function processarSolicitacao(
    reservaId: string,
    acao: "confirmar" | "negar" | "excluir"
  ) {

    if (ocupado) return;

    const reserva = reservas.find(
      (item) => item.id === reservaId
    );

    if (!reserva) {

      setMensagem(
        "Solicitação não encontrada."
      );

      return;

    }

    if (
      (acao === "confirmar" || acao === "negar") &&
      reserva.status !== "pendente"
    ) {

      setMensagem(
        "Esta solicitação já foi processada."
      );

      return;

    }

    if (
      acao === "excluir" &&
      reserva.status !== "confirmado"
    ) {

      setMensagem(
        "Somente solicitações confirmadas podem ser excluídas."
      );

      return;

    }

    const confirmacao =

      acao === "confirmar"

        ? `Deseja confirmar a solicitação de ${reserva.nome}?`

        : acao === "negar"

          ? `Deseja negar a solicitação de ${reserva.nome}?`

          : `Deseja excluir a solicitação de ${reserva.nome}? Os números continuarão vendidos.`;

    if (!window.confirm(confirmacao)) return;

    try {

      setProcessandoReserva(reservaId);
      setMensagem("");

      const usuario = auth.currentUser;

      if (!usuario) {

        throw new Error(
          "Sua sessão expirou. Entre novamente."
        );

      }

      const token =
        await usuario.getIdToken();

      const resposta =
        await fetch("/api/reservas", {

          method: "POST",

          headers: {

            "Content-Type": "application/json",

            Authorization: `Bearer ${token}`

          },

          body: JSON.stringify({

            acao,

            reservaId

          })

        });

      const textoResposta =
        await resposta.text();

      let resultado: {
        erro?: string;
        sucesso?: boolean;
      } = {};

      try {

        resultado = textoResposta
          ? JSON.parse(textoResposta)
          : {};

      } catch {

        throw new Error(
          "Resposta inválida do servidor."
        );

      }

      if (
        !resposta.ok ||
        resultado.sucesso === false
      ) {

        throw new Error(
          resultado.erro ||
          "Não foi possível processar a solicitação."
        );

      }

      // =====================================
      // CONFIRMAR
      // =====================================

      if (acao === "confirmar") {

        setReservas((atuais) =>
          atuais.map((item) =>
            item.id === reservaId
              ? { ...item, status: "confirmado" }
              : item
          )
        );

        setNumeros((atuais) =>
          atuais.map((numero) =>
            reserva.numeros.includes(numero.numero)
              ? { ...numero, status: "vendido" }
              : numero
          )
        );

        setMensagem(
          "Solicitação confirmada com sucesso!"
        );

      }

      // =====================================
      // NEGAR
      // =====================================

      if (acao === "negar") {

        setReservas((atuais) =>
          atuais.map((item) =>
            item.id === reservaId
              ? { ...item, status: "negado" }
              : item
          )
        );

        setNumeros((atuais) =>
          atuais.map((numero) =>
            reserva.numeros.includes(numero.numero)
              ? { ...numero, status: "disponivel" }
              : numero
          )
        );

        setMensagem(
          "Solicitação negada e números liberados!"
        );

      }

      // =====================================
      // EXCLUIR
      // =====================================

      if (acao === "excluir") {

        setReservas((atuais) =>
          atuais.filter(
            (item) => item.id !== reservaId
          )
        );

        setMensagem(
          "Solicitação excluída com sucesso!"
        );

      }

    } catch (erro) {

      console.error(
        "Erro ao processar solicitação:",
        erro
      );

      setMensagem(
        erro instanceof Error
          ? erro.message
          : "Erro ao processar a solicitação."
      );

    } finally {

      setProcessandoReserva(null);

    }

  }

  // =====================================
  // ENCERRAR SESSÃO
  // =====================================

  async function sair() {

    if (ocupado) return;

    try {

      setSaindo(true);

      localStorage.removeItem(CHAVE_CACHE);

      await signOut(auth);

      navegar("/login", {
        replace: true
      });

    } catch (erro) {

      console.error(
        "Erro ao encerrar sessão:",
        erro
      );

      setMensagem(
        "Não foi possível encerrar a sessão."
      );

      setSaindo(false);

    }

  }

  // =====================================
  // FORMATAÇÃO
  // =====================================

  function formatarData(
    data: Reserva["criadoEm"]
  ) {

    if (!data) {

      return "Data não disponível";

    }

    return data.toLocaleString("pt-BR");

  }

  function formatarMoeda(valor: number) {

    return valor.toLocaleString("pt-BR", {

      style: "currency",

      currency: "BRL"

    });

  }

  function formatarWhatsApp(valor: string) {

    const digitos =
      valor.replace(/\D/g, "");

    if (digitos.length === 11) {

      return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;

    }

    if (digitos.length === 10) {

      return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;

    }

    return valor;

  }

  function obterCorStatus(
    status: StatusReserva | StatusNumero
  ) {

    switch (status) {

      case "confirmado":
      case "disponivel":
        return cores.verde;

      case "pendente":
      case "reservado":
        return cores.amarelo;

      case "negado":
      case "vendido":
        return cores.vermelho;

      case "expirado":
        return cores.cinza;

      default:
        return cores.secundario;

    }

  }

  function obterNomeStatus(
    status: StatusReserva
  ) {

    switch (status) {

      case "pendente":
        return "Pendente";

      case "confirmado":
        return "Confirmada";

      case "negado":
        return "Negada";

      case "expirado":
        return "Expirada";

      default:
        return status;

    }

  }

  // =====================================
  // FILTRAR SOLICITAÇÕES
  // =====================================

  const reservasFiltradas = useMemo(() => {

    const termo =
      busca.trim().toLowerCase();

    const termoNumerico =
      termo.replace(/\D/g, "");

    return reservas.filter((reserva) => {

      if (
        filtroReserva !== "todos" &&
        reserva.status !== filtroReserva
      ) {

        return false;

      }

      if (!termo) return true;

      const nomeEncontrado =
        reserva.nome
          .toLowerCase()
          .includes(termo);

      const whatsappEncontrado =
        termoNumerico.length > 0 &&
        reserva.whatsapp
          .replace(/\D/g, "")
          .includes(termoNumerico);

      const numeroEncontrado =
        reserva.numeros.some((numero) =>
          String(numero)
            .padStart(3, "0")
            .includes(termo)
        );

      return (
        nomeEncontrado ||
        whatsappEncontrado ||
        numeroEncontrado
      );

    });

  }, [
    reservas,
    busca,
    filtroReserva
  ]);

  // =====================================
  // FILTRAR NÚMEROS
  // =====================================

  const numerosFiltrados = useMemo(() => {

    const termo = buscaNumero.trim();

    return numeros.filter((numero) => {

      const statusCorreto =

        filtroNumero === "todos" ||

        numero.status === filtroNumero;

      const numeroCorreto =

        !termo ||

        String(numero.numero)
          .padStart(3, "0")
          .includes(termo);

      return statusCorreto && numeroCorreto;

    });

  }, [
    numeros,
    filtroNumero,
    buscaNumero
  ]);

  // =====================================
  // INDICADORES
  // =====================================

  const disponiveis = numeros.filter(
    (n) => n.status === "disponivel"
  ).length;

  const reservados = numeros.filter(
    (n) => n.status === "reservado"
  ).length;

  const vendidos = numeros.filter(
    (n) => n.status === "vendido"
  ).length;

  const pendentes = reservas.filter(
    (r) => r.status === "pendente"
  ).length;

  const confirmadas = reservas.filter(
    (r) => r.status === "confirmado"
  ).length;

  const negadas = reservas.filter(
    (r) => r.status === "negado"
  ).length;

  const expiradas = reservas.filter(
    (r) => r.status === "expirado"
  ).length;

  const valorVendido =
    vendidos * VALOR_NUMERO;

  const metaCampanha =
    TOTAL_NUMEROS * VALOR_NUMERO;

  const percentualVendido =
    (vendidos / TOTAL_NUMEROS) * 100;

  // =====================================
  // INTERFACE
  // =====================================

  return (

    <main className="admin-page">

      {/* =====================================
          ESTILOS
      ===================================== */}

      <style>{`

        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap');

        .admin-page {

          --fundo: #fdf7f4;
          --branco: #ffffff;
          --rose: #e8c8bd;
          --rosa: #ad6579;
          --bordo: #733c50;
          --bordo-escuro: #542738;
          --texto: #392a30;
          --secundario: #79666d;
          --borda: #eadbd7;

          min-height: 100vh;

          background: var(--fundo);
          color: var(--texto);

          font-family: "Poppins", Arial, sans-serif;

          overflow-x: hidden;

        }

        .admin-page * {

          box-sizing: border-box;

        }

        .admin-page button,
        .admin-page input,
        .admin-page select {

          font-family: inherit;

        }

        .admin-page h1,
        .admin-page h2,
        .admin-page h3,
        .admin-page p {

          margin-top: 0;

        }

        .admin-page h1,
        .admin-page h2 {

          font-family:
            "Playfair Display",
            Georgia,
            serif;

        }

        .admin-page button {

          cursor: pointer;

        }

        .admin-page button:disabled,
        .admin-page select:disabled {

          cursor: not-allowed;
          opacity: .55;

        }

        .admin-header {

          display: flex;
          align-items: center;
          justify-content: space-between;

          gap: 20px;

          padding: 22px 5%;

          background: #ffffff;

          border-bottom: 1px solid var(--borda);

        }

        .admin-brand {

          color: var(--bordo);

          font-family:
            "Playfair Display",
            Georgia,
            serif;

          font-size: 30px;
          font-weight: 600;

          line-height: 1.2;

        }

        .admin-brand span {

          display: block;

          margin-top: 6px;

          color: var(--rosa);

          font-family: "Poppins", sans-serif;

          font-size: 10px;

          letter-spacing: 2px;

          text-transform: uppercase;

        }

        .admin-header-actions {

          display: flex;
          flex-wrap: wrap;

          gap: 10px;

        }

        .admin-header-link {

          display: inline-flex;
          align-items: center;
          justify-content: center;

          padding: 11px 18px;

          border: 1px solid var(--borda);
          border-radius: 50px;

          background: transparent;
          color: var(--bordo);

          font-size: 11px;
          font-weight: 500;

          text-decoration: none;

        }

        .admin-header-link:hover {

          background: #f9edef;

        }

        .admin-container {

          width: 100%;
          max-width: 1500px;

          margin: 0 auto;

          padding: 35px 5% 60px;

        }

        .admin-welcome {

          padding: 35px;

          background: linear-gradient(
            135deg,
            #f7e7e3,
            #e8c8bd
          );

          border: 1px solid var(--borda);
          border-radius: 25px;

          margin-bottom: 25px;

        }

        .admin-eyebrow {

          display: block;

          color: var(--bordo);

          font-size: 10px;
          font-weight: 600;

          letter-spacing: 2px;

          margin-bottom: 12px;

        }

        .admin-welcome h1 {

          color: var(--bordo-escuro);

          font-size: clamp(28px, 4vw, 43px);

          font-weight: 600;

          margin-bottom: 15px;

        }

        .admin-welcome p {

          color: var(--secundario);

          font-size: 14px;
          line-height: 1.8;

          margin-bottom: 10px;

        }

        .admin-campaign-tag {

          display: inline-block;

          margin-top: 8px;
          padding: 9px 15px;

          border-radius: 50px;

          background: rgba(255,255,255,.7);

          color: var(--bordo);

          font-size: 11px;
          font-weight: 600;

        }

        .admin-section {

          margin-top: 25px;

          padding: 28px;

          background: #ffffff;

          border: 1px solid var(--borda);
          border-radius: 22px;

          box-shadow:
            0 8px 30px rgba(115,60,80,.04);

          min-width: 0;

        }

        .admin-section h2 {

          color: var(--bordo);

          font-size: 28px;
          font-weight: 600;

          margin-bottom: 10px;

        }

        .admin-description {

          color: var(--secundario);

          font-size: 12px;
          line-height: 1.8;

        }

        .admin-sync {

          display: flex;
          align-items: center;
          justify-content: space-between;

          flex-wrap: wrap;

          gap: 20px;

        }

        .admin-sync-title {

          display: flex;
          align-items: center;

          gap: 10px;

          color: var(--bordo);

          font-size: 14px;
          font-weight: 600;

        }

        .admin-sync-dot {

          width: 9px;
          height: 9px;

          border-radius: 50%;

          background: #347653;

          box-shadow:
            0 0 0 4px rgba(52,118,83,.1);

        }

        .admin-sync p {

          margin: 10px 0 5px;

          color: var(--secundario);

          font-size: 12px;

        }

        .admin-sync small {

          color: var(--secundario);

          font-size: 10px;

        }

        .admin-button {

          display: inline-flex;
          align-items: center;
          justify-content: center;

          min-height: 45px;

          padding: 13px 22px;

          background: var(--bordo);
          color: #ffffff;

          border: none;
          border-radius: 50px;

          font-size: 11px;
          font-weight: 600;

          letter-spacing: .4px;

          transition: .2s ease;

        }

        .admin-button:hover:not(:disabled) {

          background: var(--bordo-escuro);

          box-shadow:
            0 5px 15px rgba(115,60,80,.18);

        }

        .admin-stats {

          display: grid;

          grid-template-columns:
            repeat(3, minmax(0, 1fr));

          gap: 16px;

          margin-top: 25px;

        }

        .admin-stat {

          min-width: 0;

          padding: 23px;

          background: #ffffff;

          border: 1px solid var(--borda);
          border-radius: 20px;

          box-shadow:
            0 6px 25px rgba(115,60,80,.035);

        }

        .admin-stat-label {

          display: block;

          font-size: 12px;
          font-weight: 500;

          line-height: 1.5;

          margin-bottom: 15px;

        }

        .admin-stat-value {

          display: block;

          font-size: clamp(24px, 3vw, 34px);

          font-weight: 600;

          letter-spacing: -1px;

          overflow-wrap: anywhere;

        }

        .admin-stat-detail {

          display: block;

          margin-top: 8px;

          color: var(--secundario);

          font-size: 10px;

        }

        .admin-progress-header {

          display: flex;
          align-items: center;
          justify-content: space-between;

          flex-wrap: wrap;

          gap: 12px;

        }

        .admin-progress-header strong {

          color: var(--bordo);

          font-size: 25px;

        }

        .admin-progress-track {

          width: 100%;
          height: 13px;

          margin: 20px 0;

          background: #f0e3e4;

          border-radius: 30px;

          overflow: hidden;

        }

        .admin-progress-fill {

          height: 100%;

          background: linear-gradient(
            90deg,
            #ad6579,
            #733c50
          );

          border-radius: 30px;

          transition: width .3s ease;

        }

        .admin-progress-footer {

          display: flex;
          align-items: center;
          justify-content: space-between;

          flex-wrap: wrap;

          gap: 15px;

          color: var(--secundario);

          font-size: 12px;

        }

        .admin-message {

          position: sticky;

          top: 12px;

          z-index: 10;

          margin: 20px 0 0;
          padding: 16px 20px;

          background: #fbefef;

          color: var(--bordo);

          border: 1px solid #dfc2cb;
          border-radius: 14px;

          font-size: 13px;
          line-height: 1.7;

          box-shadow:
            0 6px 20px rgba(115,60,80,.08);

        }

        .admin-filters {

          display: flex;
          flex-wrap: wrap;

          gap: 8px;

          margin: 20px 0;

        }

        .admin-filter {

          padding: 10px 15px;

          background: #fdf9f8;

          color: var(--secundario);

          border: 1px solid var(--borda);
          border-radius: 50px;

          font-size: 11px;
          font-weight: 500;

          transition: .2s ease;

        }

        .admin-filter.active {

          background: var(--bordo);

          border-color: var(--bordo);

          color: #ffffff;

        }

        .admin-filter:hover:not(.active) {

          background: #f7e7e9;

          color: var(--bordo);

        }

        .admin-reservation-list {

          display: grid;

          gap: 16px;

          margin-top: 20px;

        }

        .admin-reservation {

          padding: 23px;

          background: #fdf9f8;

          border: 1px solid var(--borda);
          border-radius: 17px;

        }

        .admin-reservation-header {

          display: flex;
          align-items: center;
          justify-content: space-between;

          flex-wrap: wrap;

          gap: 12px;

        }

        .admin-reservation-header h3 {

          color: var(--bordo-escuro);

          font-size: 17px;
          font-weight: 600;

          margin: 0;

          overflow-wrap: anywhere;

        }

        .admin-status {

          display: inline-flex;
          align-items: center;

          gap: 6px;

          padding: 6px 12px;

          border-radius: 50px;

          font-size: 10px;
          font-weight: 600;

          text-transform: uppercase;

        }

        .admin-reservation-details {

          display: grid;

          grid-template-columns:
            repeat(auto-fit, minmax(min(100%, 160px), 1fr));

          gap: 18px;

          margin-top: 22px;

        }

        .admin-reservation-details small,
        .admin-reservation-numbers small {

          color: var(--secundario);

          font-size: 11px;

        }

        .admin-reservation-details p {

          color: var(--texto);

          font-size: 13px;
          font-weight: 500;

          margin: 6px 0 0;

          overflow-wrap: anywhere;

        }

        .admin-reservation-numbers {

          margin-top: 20px;

        }

        .admin-number-tags {

          display: flex;
          flex-wrap: wrap;

          gap: 7px;

          margin-top: 10px;

        }

        .admin-number-tag {

          display: inline-flex;
          align-items: center;
          justify-content: center;

          min-width: 43px;

          padding: 8px 10px;

          background: #f3e2e6;

          color: var(--bordo);

          border: 1px solid #ead2d9;
          border-radius: 8px;

          font-size: 12px;
          font-weight: 600;

        }

        .admin-reservation-actions {

          display: flex;
          flex-wrap: wrap;

          gap: 10px;

          margin-top: 22px;

        }

        .admin-action {

          padding: 12px 18px;

          border: none;
          border-radius: 10px;

          font-size: 11px;
          font-weight: 600;

          color: #ffffff;

          text-decoration: none;

          transition: .2s ease;

        }

        .admin-action:hover:not(:disabled) {

          filter: brightness(.93);

        }

        .admin-confirm {

          background: #347653;

        }

        .admin-deny {

          background: #b34d60;

        }

        .admin-delete {

          background: transparent;

          color: #b34d60;

          border: 1px solid #e2b8c2;

        }

        .admin-whatsapp {

          background: #edf5ef;

          color: #347653;

          border: 1px solid #cce2d1;

        }

        .admin-settings-layout {

          display: grid;

          grid-template-columns:
            minmax(0, 1.5fr) minmax(0, 1fr);

          gap: 20px;

          align-items: start;

        }

        .admin-settings-fields {

          display: grid;

          gap: 20px;

          margin-top: 25px;

        }

        .admin-settings-fields label {

          color: var(--texto);

          font-size: 13px;
          font-weight: 500;

        }

        .admin-settings-fields small {

          display: block;

          margin-top: 7px;

          color: var(--secundario);

          font-size: 10px;

          line-height: 1.7;

        }

        .admin-page input:focus,
        .admin-page select:focus {

          outline: none;

          border-color: var(--rosa) !important;

          box-shadow:
            0 0 0 3px rgba(173,101,121,.1);

        }

        .admin-page input:disabled {

          background: #f2e9e8 !important;

          color: var(--secundario) !important;

          cursor: not-allowed;

        }

        .admin-numbers-grid {

          display: grid;

          grid-template-columns:
            repeat(auto-fill, minmax(115px, 1fr));

          gap: 12px;

          margin-top: 22px;

        }

        .admin-number-card {

          padding: 15px 10px;

          background: #ffffff;

          border: 1px solid var(--borda);
          border-radius: 13px;

          text-align: center;

        }

        .admin-number-card strong {

          display: block;

          font-size: 22px;
          font-weight: 600;

          margin-bottom: 12px;

        }

        .admin-number-card select {

          width: 100%;

          padding: 8px 4px;

          background: #ffffff;

          color: var(--texto);

          border: 1px solid var(--borda);
          border-radius: 7px;

          font-size: 11px;

        }

        .admin-number-card small {

          display: block;

          margin-top: 8px;

          color: var(--bordo);

          font-size: 10px;

        }

        .admin-empty {

          padding: 30px 15px;

          text-align: center;

          color: var(--secundario);

          background: #fdf9f8;

          border: 1px dashed var(--borda);
          border-radius: 14px;

          font-size: 13px;

          line-height: 1.8;

        }

        .admin-footer {

          padding: 35px 20px;

          background: var(--bordo-escuro);

          color: #ead4dc;

          text-align: center;

          font-size: 11px;

          line-height: 1.8;

        }

        .admin-footer strong {

          display: block;

          margin-bottom: 10px;

          color: #ffffff;

          font-family:
            "Playfair Display",
            Georgia,
            serif;

          font-size: 24px;
          font-weight: 500;

        }

        @media (max-width: 850px) {

          .admin-settings-layout {

            grid-template-columns: 1fr;

            gap: 0;

          }

          .admin-stats {

            grid-template-columns:
              repeat(2, minmax(0, 1fr));

          }

        }

        @media (max-width: 550px) {

          .admin-header {

            padding: 18px 4%;

            gap: 10px;

          }

          .admin-brand {

            font-size: 23px;

          }

          .admin-brand span {

            font-size: 8px;

            letter-spacing: 1px;

          }

          .admin-header-actions {

            gap: 6px;

          }

          .admin-header-link {

            padding: 9px 11px;

            font-size: 9px;

          }

          .admin-container {

            padding: 22px 4% 35px;

          }

          .admin-welcome {

            padding: 25px 20px;

            border-radius: 20px;

          }

          .admin-welcome p {

            font-size: 12px;

          }

          .admin-section {

            padding: 20px 16px;

            border-radius: 18px;

          }

          .admin-section h2 {

            font-size: 24px;

          }

          .admin-sync .admin-button {

            width: 100%;

          }

          .admin-stats {

            gap: 10px;

          }

          .admin-stat {

            padding: 17px 13px;

            border-radius: 15px;

          }

          .admin-stat-label {

            font-size: 10px;

          }

          .admin-stat-value {

            font-size: 25px;

          }

          .admin-stat-detail {

            font-size: 9px;

          }

          .admin-reservation {

            padding: 18px 14px;

          }

          .admin-reservation-header h3 {

            font-size: 15px;

          }

          .admin-reservation-details {

            grid-template-columns:
              repeat(2, minmax(0, 1fr));

            gap: 15px;

          }

          .admin-reservation-details p {

            font-size: 12px;

          }

          .admin-reservation-actions {

            gap: 8px;

          }

          .admin-action {

            flex: 1 1 auto;

            text-align: center;

            padding: 12px 10px;

            font-size: 10px;

          }

          .admin-numbers-grid {

            grid-template-columns:
              repeat(3, minmax(0, 1fr));

            gap: 8px;

          }

          .admin-number-card {

            padding: 12px 6px;

          }

          .admin-number-card strong {

            font-size: 19px;

          }

          .admin-number-card select {

            font-size: 10px;

          }

          .admin-page input {

            font-size: 16px !important;

          }

          .admin-settings-fields .admin-button {

            width: 100%;

          }

        }

        @media (prefers-reduced-motion: reduce) {

          .admin-page * {

            animation: none !important;
            transition: none !important;

          }

        }

      `}</style>

      {/* =====================================
          CABEÇALHO
      ===================================== */}

      <header className="admin-header">

        <div className="admin-brand">

          Beleza

          <span>& Solidariedade</span>

        </div>

        <div className="admin-header-actions">

          <a
            href="/"
            className="admin-header-link"
            target="_blank"
            rel="noopener noreferrer"
          >

            Ver campanha

          </a>

          <button

            type="button"

            className="admin-header-link"

            onClick={sair}

            disabled={ocupado}

          >

            {saindo ? "Saindo..." : "Sair"}

          </button>

        </div>

      </header>

      <div className="admin-container">

        {/* =====================================
            APRESENTAÇÃO
        ===================================== */}

        <section className="admin-welcome">

          <span className="admin-eyebrow">

            GESTÃO DA CAMPANHA

          </span>

          <h1>

            Painel administrativo

          </h1>

          <p>

            Campanha beneficente em prol de
            Alane Carvalho.

          </p>

          <p>

            Micropigmentação de sobrancelhas
            com Ayalla Santana.

          </p>

          <span className="admin-campaign-tag">

            200 números • R$ 20,00 por número

          </span>

        </section>

        {/* =====================================
            SINCRONIZAÇÃO
        ===================================== */}

        <section className="admin-section admin-sync">

          <div>

            <div className="admin-sync-title">

              <span

                className="admin-sync-dot"

                style={{

                  background: ultimaAtualizacao
                    ? cores.verde
                    : cores.amarelo

                }}

              />

              Controle de atualização

            </div>

            <p>

              {ultimaAtualizacao

                ? `Última sincronização completa: ${ultimaAtualizacao}`

                : "Ainda não há sincronização completa registrada."}

            </p>

            <small>

              Atualização manual para reduzir
              o consumo de leituras do Firebase.

            </small>

          </div>

          <button

            type="button"

            className="admin-button"

            onClick={carregarDadosFirebase}

            disabled={ocupado}

          >

            {carregandoDados

              ? "ATUALIZANDO..."

              : "ATUALIZAR DADOS"}

          </button>

        </section>

        {/* =====================================
            MENSAGENS
        ===================================== */}

        {mensagem && (

          <div

            className="admin-message"

            role="status"

            style={{

              display: "flex",

              justifyContent: "space-between",

              alignItems: "center",

              gap: 15

            }}

          >

            <span>{mensagem}</span>

            <button

              type="button"

              onClick={() => setMensagem("")}

              aria-label="Fechar mensagem"

              style={{

                background: "transparent",

                border: "none",

                color: cores.bordo,

                fontSize: 20

              }}

            >

              ×

            </button>

          </div>

        )}

        {/* =====================================
            INDICADORES
        ===================================== */}

        <section className="admin-stats">

          <div className="admin-stat">

            <span

              className="admin-stat-label"

              style={{ color: cores.bordo }}

            >

              Total cadastrado

            </span>

            <strong

              className="admin-stat-value"

              style={{ color: cores.bordo }}

            >

              {numeros.length}

            </strong>

            <small className="admin-stat-detail">

              De 200 números

            </small>

          </div>

          <div className="admin-stat">

            <span

              className="admin-stat-label"

              style={{ color: cores.verde }}

            >

              Disponíveis

            </span>

            <strong

              className="admin-stat-value"

              style={{ color: cores.verde }}

            >

              {disponiveis}

            </strong>

            <small className="admin-stat-detail">

              Disponíveis para participação

            </small>

          </div>

          <div className="admin-stat">

            <span

              className="admin-stat-label"

              style={{ color: cores.amarelo }}

            >

              Reservados

            </span>

            <strong

              className="admin-stat-value"

              style={{ color: cores.amarelo }}

            >

              {reservados}

            </strong>

            <small className="admin-stat-detail">

              Aguardando confirmação

            </small>

          </div>

          <div className="admin-stat">

            <span

              className="admin-stat-label"

              style={{ color: cores.vermelho }}

            >

              Vendidos

            </span>

            <strong

              className="admin-stat-value"

              style={{ color: cores.vermelho }}

            >

              {vendidos}

            </strong>

            <small className="admin-stat-detail">

              Números marcados como vendidos

            </small>

          </div>

          <div className="admin-stat">

            <span

              className="admin-stat-label"

              style={{ color: cores.bordo }}

            >

              Solicitações pendentes

            </span>

            <strong

              className="admin-stat-value"

              style={{ color: cores.bordo }}

            >

              {pendentes}

            </strong>

            <small className="admin-stat-detail">

              Aguardando análise

            </small>

          </div>

          <div className="admin-stat">

            <span

              className="admin-stat-label"

              style={{ color: cores.verde }}

            >

              Valor dos números vendidos

            </span>

            <strong

              className="admin-stat-value"

              style={{ color: cores.verde }}

            >

              {formatarMoeda(valorVendido)}

            </strong>

            <small className="admin-stat-detail">

              Conforme os números vendidos

            </small>

          </div>

        </section>

        {/* =====================================
            PROGRESSO DA CAMPANHA
        ===================================== */}

        <section className="admin-section">

          <div className="admin-progress-header">

            <div>

              <span className="admin-eyebrow">

                ACOMPANHAMENTO

              </span>

              <h2>

                Progresso da campanha

              </h2>

            </div>

            <strong>

              {percentualVendido.toFixed(1)}%

            </strong>

          </div>

          <div

            className="admin-progress-track"

            role="progressbar"

            aria-label="Percentual de números vendidos"

            aria-valuemin={0}

            aria-valuemax={100}

            aria-valuenow={
              Math.min(100, percentualVendido)
            }

          >

            <div

              className="admin-progress-fill"

              style={{

                width: `${Math.min(
                  100,
                  percentualVendido
                )}%`

              }}

            />

          </div>

          <div className="admin-progress-footer">

            <span>

              {vendidos} de {TOTAL_NUMEROS}
              {" "}números vendidos

            </span>

            <span>

              <strong>

                {formatarMoeda(valorVendido)}

              </strong>

              {" "}de{" "}

              {formatarMoeda(metaCampanha)}

            </span>

          </div>

        </section>

        {/* =====================================
            SOLICITAÇÕES RECEBIDAS
        ===================================== */}

        <section className="admin-section">

          <span className="admin-eyebrow">

            PARTICIPANTES

          </span>

          <h2>

            Solicitações recebidas

          </h2>

          <p className="admin-description">

            Consulte, confirme ou negue
            as solicitações da campanha.

          </p>

          <input

            type="search"

            value={busca}

            onChange={(e) =>
              setBusca(e.target.value)
            }

            placeholder="Pesquisar nome, WhatsApp ou número..."

            aria-label="Pesquisar solicitações"

            style={estiloCampo}

          />

          {/* FILTROS */}

          <div className="admin-filters">

            <button

              type="button"

              className={`admin-filter ${
                filtroReserva === "todos"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroReserva("todos")
              }

            >

              Todas ({reservas.length})

            </button>

            <button

              type="button"

              className={`admin-filter ${
                filtroReserva === "pendente"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroReserva("pendente")
              }

            >

              Pendentes ({pendentes})

            </button>

            <button

              type="button"

              className={`admin-filter ${
                filtroReserva === "confirmado"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroReserva("confirmado")
              }

            >

              Confirmadas ({confirmadas})

            </button>

            <button

              type="button"

              className={`admin-filter ${
                filtroReserva === "negado"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroReserva("negado")
              }

            >

              Negadas ({negadas})

            </button>

            <button

              type="button"

              className={`admin-filter ${
                filtroReserva === "expirado"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroReserva("expirado")
              }

            >

              Expiradas ({expiradas})

            </button>

          </div>

          <p className="admin-description">

            {reservasFiltradas.length}
            {" "}solicitação(ões) encontrada(s).

          </p>

          {carregandoReservas ? (

            <div className="admin-empty">

              {carregandoDados

                ? "Carregando solicitações..."

                : "Solicitações ainda não carregadas. Clique em Atualizar dados."}

            </div>

          ) : reservasFiltradas.length === 0 ? (

            <div className="admin-empty">

              {busca || filtroReserva !== "todos"

                ? "Nenhuma solicitação encontrada."

                : "Nenhuma solicitação recebida até o momento."}

            </div>

          ) : (

            <div className="admin-reservation-list">

              {reservasFiltradas.map((reserva) => {

                const pendente =
                  reserva.status === "pendente";

                const confirmada =
                  reserva.status === "confirmado";

                const processando =
                  processandoReserva === reserva.id;

                const corStatus =
                  obterCorStatus(reserva.status);

                const telefone =
                  reserva.whatsapp.replace(/\D/g, "");

                const telefoneValido =
                  telefone.length === 10 ||
                  telefone.length === 11;

                return (

                  <article

                    key={reserva.id}

                    className="admin-reservation"

                  >

                    <div className="admin-reservation-header">

                      <h3>

                        {reserva.nome ||
                          "Participante sem nome"}

                      </h3>

                      <span

                        className="admin-status"

                        style={{

                          color: corStatus,

                          background: `${corStatus}12`,

                          border: `1px solid ${corStatus}35`

                        }}

                      >

                        ● {obterNomeStatus(reserva.status)}

                      </span>

                    </div>

                    {/* DADOS DO PARTICIPANTE */}

                    <div className="admin-reservation-details">

                      <div>

                        <small>WhatsApp</small>

                        <p>

                          {formatarWhatsApp(
                            reserva.whatsapp
                          )}

                        </p>

                      </div>

                      <div>

                        <small>Quantidade</small>

                        <p>{reserva.quantidade}</p>

                      </div>

                      <div>

                        <small>Valor de referência</small>

                        <p

                          style={{

                            color: cores.verde,

                            fontWeight: 600

                          }}

                        >

                          {formatarMoeda(
                            Number(reserva.valorTotal)
                          )}

                        </p>

                      </div>

                      <div>

                        <small>

                          Data da solicitação

                        </small>

                        <p>

                          {formatarData(
                            reserva.criadoEm
                          )}

                        </p>

                      </div>

                    </div>

                    {/* NÚMEROS ESCOLHIDOS */}

                    <div className="admin-reservation-numbers">

                      <small>

                        Números escolhidos

                      </small>

                      <div className="admin-number-tags">

                        {[...reserva.numeros]

                          .sort((a, b) => a - b)

                          .map((numero) => (

                            <span

                              key={numero}

                              className="admin-number-tag"

                            >

                              {String(numero).padStart(3, "0")}

                            </span>

                          ))}

                      </div>

                    </div>

                    {/* AÇÕES */}

                    <div className="admin-reservation-actions">

                      {pendente && (

                        <>

                          <button

                            type="button"

                            className="admin-action admin-confirm"

                            disabled={ocupado}

                            onClick={() =>

                              processarSolicitacao(

                                reserva.id,

                                "confirmar"

                              )

                            }

                          >

                            {processando

                              ? "PROCESSANDO..."

                              : "✓ CONFIRMAR"}

                          </button>

                          <button

                            type="button"

                            className="admin-action admin-deny"

                            disabled={ocupado}

                            onClick={() =>

                              processarSolicitacao(

                                reserva.id,

                                "negar"

                              )

                            }

                          >

                            {processando

                              ? "PROCESSANDO..."

                              : "NEGAR"}

                          </button>

                        </>

                      )}

                      {telefoneValido && (

                        <a

                          className="admin-action admin-whatsapp"

                          href={`https://wa.me/55${telefone}`}

                          target="_blank"

                          rel="noopener noreferrer"

                        >

                          WHATSAPP

                        </a>

                      )}

                      {confirmada && (

                        <button

                          type="button"

                          className="admin-action admin-delete"

                          disabled={ocupado}

                          onClick={() =>

                            processarSolicitacao(

                              reserva.id,

                              "excluir"

                            )

                          }

                        >

                          {processando

                            ? "PROCESSANDO..."

                            : "EXCLUIR SOLICITAÇÃO"}

                        </button>

                      )}

                    </div>

                    {reserva.status === "expirado" && (

                      <p

                        style={{

                          marginTop: 15,

                          marginBottom: 0,

                          fontSize: 11,

                          color: cores.secundario

                        }}

                      >

                        O prazo desta reserva terminou.

                      </p>

                    )}

                  </article>

                );

              })}

            </div>

          )}

        </section>

        {/* =====================================
            CONFIGURAÇÕES E CADASTRO
        ===================================== */}

        <div className="admin-settings-layout">

          {/* CONFIGURAÇÕES */}

          <section className="admin-section">

            <span className="admin-eyebrow">

              PREFERÊNCIAS

            </span>

            <h2>

              Configurações da campanha

            </h2>

            <p className="admin-description">

              Gerencie os dados de pagamento,
              sorteio e prazo de reserva.

            </p>

            {carregandoConfig ? (

              <div className="admin-empty">

                {carregandoDados

                  ? "Carregando configurações..."

                  : "Configurações ainda não carregadas. Atualize os dados."}

              </div>

            ) : (

              <div className="admin-settings-fields">

                <label>

                  Data do sorteio

                  <input

                    type="date"

                    value={configuracao.dataSorteio}

                    disabled={ocupado}

                    onChange={(e) =>

                      atualizarConfiguracao(

                        "dataSorteio",

                        e.target.value

                      )

                    }

                    style={estiloCampo}

                  />

                  <small>

                    Deixe vazio enquanto a data
                    não estiver definida.

                  </small>

                </label>

                <label>

                  Chave PIX (e-mail)

                  <input

                    type="email"

                    value={configuracao.chavePix}

                    disabled={ocupado}

                    onChange={(e) =>

                      atualizarConfiguracao(

                        "chavePix",

                        e.target.value

                      )

                    }

                    placeholder="Digite a chave PIX"

                    style={estiloCampo}

                  />

                </label>

                <label>

                  Nome da titular

                  <input

                    type="text"

                    value={configuracao.nomeTitular}

                    disabled={ocupado}

                    onChange={(e) =>

                      atualizarConfiguracao(

                        "nomeTitular",

                        e.target.value

                      )

                    }

                    placeholder="Nome da titular da chave PIX"

                    style={estiloCampo}

                  />

                </label>

                <label>

                  Valor por número (R$)

                  <input

                    type="number"

                    value={VALOR_NUMERO}

                    disabled

                    style={estiloCampo}

                  />

                  <small>

                    Valor fixado em R$ 20,00.

                  </small>

                </label>

                <label>

                  Quantidade de números

                  <input

                    type="number"

                    value={TOTAL_NUMEROS}

                    disabled

                    style={estiloCampo}

                  />

                  <small>

                    Esta campanha possui 200 números.

                  </small>

                </label>

                <label>

                  Prazo de reserva (minutos)

                  <input

                    type="number"

                    min="1"

                    step="1"

                    value={configuracao.prazoReserva}

                    disabled={ocupado}

                    onChange={(e) =>

                      atualizarConfiguracao(

                        "prazoReserva",

                        e.target.value

                      )

                    }

                    style={estiloCampo}

                  />

                </label>

                <button

                  type="button"

                  className="admin-button"

                  onClick={salvarConfiguracoes}

                  disabled={ocupado}

                >

                  {salvandoConfig

                    ? "SALVANDO..."

                    : "SALVAR CONFIGURAÇÕES"}

                </button>

              </div>

            )}

          </section>

          {/* CADASTRO DOS NÚMEROS */}

          <section className="admin-section">

            <span className="admin-eyebrow">

              BANCO DE DADOS

            </span>

            <h2>

              Cadastro dos números

            </h2>

            <p className="admin-description">

              Cadastre automaticamente os números
              de 001 até 200.

            </p>

            <div

              style={{

                padding: 20,

                margin: "22px 0",

                borderRadius: 15,

                background: "#f9edef",

                textAlign: "center"

              }}

            >

              <strong

                style={{

                  color: cores.bordo,

                  fontSize: 32

                }}

              >

                {numeros.length}/200

              </strong>

              <p

                style={{

                  margin: "8px 0 0",

                  fontSize: 12,

                  color: cores.secundario

                }}

              >

                Números cadastrados no painel

              </p>

            </div>

            <p className="admin-description">

              Os números já existentes serão
              preservados. Apenas os números
              faltantes serão criados.

            </p>

            <button

              type="button"

              className="admin-button"

              onClick={criarNumeros}

              disabled={ocupado}

              style={{ width: "100%" }}

            >

              {carregando

                ? "CADASTRANDO..."

                : "CRIAR 200 NÚMEROS"}

            </button>

          </section>

        </div>

        {/* =====================================
            GERENCIAMENTO DOS NÚMEROS
        ===================================== */}

        <section className="admin-section">

          <span className="admin-eyebrow">

            CONTROLE DE DISPONIBILIDADE

          </span>

          <h2>

            Gerenciar números

          </h2>

          <p className="admin-description">

            Consulte e altere manualmente
            o status dos números da campanha.

          </p>

          <input

            type="search"

            value={buscaNumero}

            onChange={(e) =>

              setBuscaNumero(e.target.value)

            }

            placeholder="Pesquisar número. Ex.: 025"

            aria-label="Pesquisar número"

            inputMode="numeric"

            style={estiloCampo}

          />

          {/* FILTROS DOS NÚMEROS */}

          <div className="admin-filters">

            <button

              type="button"

              className={`admin-filter ${
                filtroNumero === "todos"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroNumero("todos")
              }

            >

              Todos ({numeros.length})

            </button>

            <button

              type="button"

              className={`admin-filter ${
                filtroNumero === "disponivel"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroNumero("disponivel")
              }

            >

              Disponíveis ({disponiveis})

            </button>

            <button

              type="button"

              className={`admin-filter ${
                filtroNumero === "reservado"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroNumero("reservado")
              }

            >

              Reservados ({reservados})

            </button>

            <button

              type="button"

              className={`admin-filter ${
                filtroNumero === "vendido"
                  ? "active"
                  : ""
              }`}

              onClick={() =>
                setFiltroNumero("vendido")
              }

            >

              Vendidos ({vendidos})

            </button>

          </div>

          <p className="admin-description">

            Exibindo {numerosFiltrados.length}
            {" "}números.

          </p>

          {numerosFiltrados.length === 0 ? (

            <div className="admin-empty">

              Nenhum número encontrado.

            </div>

          ) : (

            <div className="admin-numbers-grid">

              {numerosFiltrados.map((item) => {

                const corStatus =
                  obterCorStatus(item.status);

                return (

                  <div

                    key={item.id}

                    className="admin-number-card"

                    style={{

                      background: `${corStatus}08`,

                      borderColor: `${corStatus}35`

                    }}

                  >

                    <strong

                      style={{ color: corStatus }}

                    >

                      {String(item.numero).padStart(3, "0")}

                    </strong>

                    <select

                      value={item.status}

                      disabled={ocupado}

                      aria-label={`Status do número ${item.numero}`}

                      onChange={(e) =>

                        alterarStatus(

                          item.id,

                          e.target.value as StatusNumero

                        )

                      }

                    >

                      <option value="disponivel">

                        Disponível

                      </option>

                      <option value="reservado">

                        Reservado

                      </option>

                      <option value="vendido">

                        Vendido

                      </option>

                    </select>

                    {atualizando === item.id && (

                      <small>

                        Salvando...

                      </small>

                    )}

                  </div>

                );

              })}

            </div>

          )}

        </section>

      </div>

      {/* =====================================
          RODAPÉ
      ===================================== */}

      <footer className="admin-footer">

        <strong>

          Beleza & Solidariedade

        </strong>

        <p>

          Painel administrativo da campanha
          beneficente em prol de Alane Carvalho.

        </p>

        <p>

          Por Alane Carvalho. Pela vida. Pela esperança.

        </p>

      </footer>

    </main>

  );

}

export default Admin;