import { useState } from "react";
import type { FormEvent, CSSProperties } from "react";

import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase";
import { useNavigate } from "react-router-dom";

function Login() {

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);

  const navegar = useNavigate();

  // =====================================
  // AUTENTICAÇÃO
  // =====================================

  async function entrar(e: FormEvent<HTMLFormElement>) {

    e.preventDefault();

    if (carregando) return;

    setErro("");
    setCarregando(true);

    try {

      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        senha
      );

      navegar("/admin", {
        replace: true
      });

    } catch {

      setErro("Não foi possível entrar. Verifique seu e-mail e sua senha.");

    } finally {

      setCarregando(false);

    }

  }

  return (

    <main className="login-page">

      {/* =====================================
          ESTILOS DA PÁGINA
      ===================================== */}

      <style>{`

        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap');

        .login-page {

          min-height: 100vh;
          min-height: 100dvh;

          display: flex;
          align-items: center;
          justify-content: center;

          padding: 25px;

          background: linear-gradient(
            135deg,
            #fdf7f4 0%,
            #f4e3de 50%,
            #e8c8bd 100%
          );

          color: #392a30;

          font-family: "Poppins", Arial, sans-serif;

        }

        .login-page * {

          box-sizing: border-box;

        }

        .login-page input,
        .login-page button {

          font-family: inherit;

        }

        .login-container {

          width: 100%;
          max-width: 440px;

        }

        .login-card {

          position: relative;

          width: 100%;

          padding: 40px 35px;

          background: #ffffff;

          border: 1px solid #eadbd7;
          border-radius: 28px;

          box-shadow:
            0 20px 70px rgba(115, 60, 80, .12);

        }

        .login-symbol {

          display: flex;
          align-items: center;
          justify-content: center;

          width: 72px;
          height: 72px;

          margin: 0 auto 20px;

          background: #f7e7e9;
          color: #733c50;

          border: 1px solid #ead2d9;
          border-radius: 50%;

          font-family: Arial, sans-serif;
          font-size: 40px;

        }

        .login-brand {

          text-align: center;

          margin-bottom: 30px;

        }

        .login-brand h1 {

          margin: 0;

          color: #733c50;

          font-family:
            "Playfair Display",
            Georgia,
            serif;

          font-size: 36px;
          font-weight: 600;

          letter-spacing: -1px;
          line-height: 1.2;

        }

        .login-brand h1 span {

          display: block;

          margin-top: 8px;

          color: #ad6579;

          font-family: "Poppins", sans-serif;

          font-size: 11px;
          font-weight: 500;

          letter-spacing: 3px;
          text-transform: uppercase;

        }

        .login-divider {

          width: 45px;
          height: 2px;

          margin: 25px auto;

          background: #ad6579;

          border-radius: 5px;

        }

        .login-heading {

          text-align: center;

          margin-bottom: 30px;

        }

        .login-heading h2 {

          margin: 0 0 10px;

          color: #542738;

          font-family:
            "Playfair Display",
            Georgia,
            serif;

          font-size: 28px;
          font-weight: 600;

        }

        .login-heading p {

          margin: 0;

          color: #79666d;

          font-size: 12px;
          line-height: 1.8;

        }

        .login-label {

          display: block;

          margin-bottom: 8px;

          color: #392a30;

          font-size: 13px;
          font-weight: 500;

        }

        .login-input {

          width: 100%;
          min-height: 53px;

          padding: 14px 16px;

          background: #fdf9f8;
          color: #392a30;

          border: 1px solid #eadbd7;
          border-radius: 12px;

          font-size: 14px;

          outline: none;

          transition:
            border-color .2s ease,
            box-shadow .2s ease;

        }

        .login-input:focus {

          border-color: #ad6579;

          box-shadow:
            0 0 0 4px rgba(173, 101, 121, .10);

        }

        .login-input::placeholder {

          color: #a8949c;

          font-size: 12px;

        }

        .login-input:disabled {

          opacity: .6;

        }

        .login-field {

          margin-bottom: 22px;

        }

        .login-password {

          position: relative;

        }

        .login-password .login-input {

          padding-right: 65px;

        }

        .login-toggle-password {

          position: absolute;

          right: 12px;
          top: 50%;

          transform: translateY(-50%);

          padding: 5px;

          background: transparent;
          color: #733c50;

          border: none;

          font-size: 10px;
          font-weight: 600;

          cursor: pointer;

        }

        .login-error {

          margin: 0 0 20px;
          padding: 13px 15px;

          background: #fff0f1;
          color: #a1374c;

          border: 1px solid #e4b7c0;
          border-radius: 10px;

          font-size: 12px;
          line-height: 1.7;

        }

        .login-button {

          display: flex;
          align-items: center;
          justify-content: center;

          gap: 10px;

          width: 100%;
          min-height: 54px;

          padding: 15px;

          background: #733c50;
          color: #ffffff;

          border: none;
          border-radius: 50px;

          font-size: 12px;
          font-weight: 600;

          letter-spacing: 1px;

          cursor: pointer;

          transition:
            background .2s ease,
            transform .2s ease,
            box-shadow .2s ease;

        }

        .login-button:hover:not(:disabled) {

          background: #542738;

          transform: translateY(-2px);

          box-shadow:
            0 8px 22px rgba(115, 60, 80, .22);

        }

        .login-button:disabled {

          opacity: .6;

          cursor: not-allowed;

        }

        .login-button:focus-visible,
        .login-toggle-password:focus-visible,
        .login-back:focus-visible {

          outline: 2px solid #ad6579;
          outline-offset: 4px;

        }

        .login-spinner {

          width: 16px;
          height: 16px;

          border: 2px solid rgba(255, 255, 255, .35);
          border-top-color: #ffffff;

          border-radius: 50%;

          animation: login-spin .8s linear infinite;

        }

        @keyframes login-spin {

          to {

            transform: rotate(360deg);

          }

        }

        .login-back {

          display: flex;
          align-items: center;
          justify-content: center;

          gap: 8px;

          width: 100%;

          margin-top: 22px;
          padding: 13px;

          background: transparent;
          color: #733c50;

          border: 1px solid #eadbd7;
          border-radius: 50px;

          text-decoration: none;

          font-size: 11px;
          font-weight: 500;

          transition: .2s ease;

        }

        .login-back:hover {

          background: #f9edef;
          border-color: #ad6579;

        }

        .login-footer {

          margin-top: 28px;

          text-align: center;

          color: #79666d;

          font-size: 11px;
          line-height: 1.9;

        }

        .login-footer strong {

          display: block;

          margin-bottom: 5px;

          color: #733c50;

          font-size: 12px;
          font-weight: 600;

        }

        .login-restricted {

          display: flex;
          align-items: center;
          justify-content: center;

          gap: 7px;

          margin-top: 25px;
          padding-top: 20px;

          border-top: 1px solid #eadbd7;

          color: #79666d;

          font-size: 10px;

        }

        @media (max-width: 480px) {

          .login-page {

            padding: 18px;

          }

          .login-card {

            padding: 30px 24px;

            border-radius: 24px;

          }

          .login-brand h1 {

            font-size: 32px;

          }

          .login-heading h2 {

            font-size: 25px;

          }

          .login-input {

            font-size: 16px;

          }

          .login-symbol {

            width: 62px;
            height: 62px;

            font-size: 35px;

          }

        }

        @media (prefers-reduced-motion: reduce) {

          .login-page * {

            animation: none !important;
            transition: none !important;

          }

        }

      `}</style>

      {/* =====================================
          CONTAINER PRINCIPAL
      ===================================== */}

      <div className="login-container">

        <form
          className="login-card"
          onSubmit={entrar}
        >

          {/* IDENTIDADE VISUAL */}

          <div
            className="login-symbol"
            aria-hidden="true"
          >

            ♡

          </div>

          <div className="login-brand">

            <h1>

              Beleza

              <span>

                & Solidariedade

              </span>

            </h1>

          </div>

          <div className="login-divider" />

          {/* TÍTULO */}

          <div className="login-heading">

            <h2>

              Área administrativa

            </h2>

            <p>

              Entre com suas credenciais para
              gerenciar a campanha beneficente.

            </p>

          </div>

          {/* =====================================
              CAMPO DE E-MAIL
          ===================================== */}

          <div className="login-field">

            <label
              htmlFor="login-email"
              className="login-label"
            >

              E-mail

            </label>

            <input

              id="login-email"

              className="login-input"

              type="email"

              value={email}

              onChange={(e) =>
                setEmail(e.target.value)
              }

              placeholder="Digite seu e-mail"

              autoComplete="username"

              autoCapitalize="none"

              spellCheck={false}

              disabled={carregando}

              required

            />

          </div>

          {/* =====================================
              CAMPO DE SENHA
          ===================================== */}

          <div className="login-field">

            <label
              htmlFor="login-senha"
              className="login-label"
            >

              Senha

            </label>

            <div className="login-password">

              <input

                id="login-senha"

                className="login-input"

                type={
                  mostrarSenha
                    ? "text"
                    : "password"
                }

                value={senha}

                onChange={(e) =>
                  setSenha(e.target.value)
                }

                placeholder="Digite sua senha"

                autoComplete="current-password"

                disabled={carregando}

                required

              />

              <button

                type="button"

                className="login-toggle-password"

                onClick={() =>
                  setMostrarSenha((atual) => !atual)
                }

                aria-label={
                  mostrarSenha
                    ? "Ocultar senha"
                    : "Mostrar senha"
                }

                aria-pressed={mostrarSenha}

              >

                {mostrarSenha
                  ? "OCULTAR"
                  : "MOSTRAR"}

              </button>

            </div>

          </div>

          {/* =====================================
              MENSAGEM DE ERRO
          ===================================== */}

          {erro && (

            <div
              className="login-error"
              role="alert"
            >

              {erro}

            </div>

          )}

          {/* =====================================
              BOTÃO DE ACESSO
          ===================================== */}

          <button

            type="submit"

            className="login-button"

            disabled={carregando}

            aria-busy={carregando}

          >

            {carregando && (

              <span
                className="login-spinner"
                aria-hidden="true"
              />

            )}

            {carregando
              ? "ENTRANDO..."
              : "ACESSAR PAINEL"}

          </button>

          {/* =====================================
              RETORNAR À RIFA
          ===================================== */}

          <a

            href="/"

            className="login-back"

          >

            ← Voltar para a campanha

          </a>

          {/* =====================================
              ACESSO RESTRITO
          ===================================== */}

          <div className="login-restricted">

            <svg

              width="14"

              height="14"

              viewBox="0 0 24 24"

              fill="none"

              stroke="currentColor"

              strokeWidth="1.8"

              strokeLinecap="round"

              strokeLinejoin="round"

              aria-hidden="true"

            >

              <rect
                x="4"
                y="11"
                width="16"
                height="11"
                rx="2"
              />

              <path d="M8 11V7a4 4 0 0 1 8 0v4" />

            </svg>

            Acesso restrito à administração

          </div>

        </form>

        {/* =====================================
            RODAPÉ
        ===================================== */}

        <footer className="login-footer">

          <strong>

            Beleza & Solidariedade

          </strong>

          Campanha beneficente em prol de Alane Carvalho.

          <p style={estiloMensagem}>

            Por Alane Carvalho. Pela vida. Pela esperança.

          </p>

        </footer>

      </div>

    </main>

  );

}

const estiloMensagem: CSSProperties = {

  marginTop: 8,

  color: "#733c50",

  fontSize: 10,

  fontWeight: 500

};

export default Login;