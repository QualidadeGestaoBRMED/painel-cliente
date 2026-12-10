"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock3,
  Info,
  LayoutList,
  Loader2,
  LockKeyhole,
  Mail,
  MailCheck,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";

import { entrarComCodigoAction, pedirCodigoAction } from "@/src/app/login/acoes";
import s from "@/src/app/login/login-cliente.module.css";

const DIGITOS = 6;
const REENVIO_S = 60;
const emailValido = (valor: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim());

// Login do cliente (Ponto focal e Membro): e-mail → código de 6 dígitos por e-mail. A equipe BR MED
// entra pelo Google em /login/brmed.
export function LoginCliente({ aviso }: { aviso?: string }) {
  const [etapa, setEtapa] = useState<"email" | "codigo">("email");
  const [email, setEmail] = useState("");
  const [erroDoEmail, setErroDoEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erroDoCodigo, setErroDoCodigo] = useState("");
  const [nota, setNota] = useState(aviso ?? "");
  const [confirmado, setConfirmado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [espera, setEspera] = useState(0);
  const [tremor, setTremor] = useState(0);
  const caixas = useRef<Array<HTMLInputElement | null>>([]);
  const campoEmail = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (espera <= 0) return;
    const id = setTimeout(() => setEspera((valor) => valor - 1), 1000);
    return () => clearTimeout(id);
  }, [espera]);

  useEffect(() => {
    if (etapa === "email") campoEmail.current?.focus();
    else caixas.current[0]?.focus();
  }, [etapa]);

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!emailValido(email)) return setErroDoEmail("Informe um e-mail válido.");
    setErroDoEmail("");
    setNota("");
    setCarregando(true);
    const resultado = await pedirCodigoAction(email);
    if (resultado.ok && "google" in resultado) {
      setNota("Este e-mail é da equipe BR MED. Levando você para entrar com o Google…");
      window.location.assign(resultado.google);
      return;
    }
    setCarregando(false);
    if (!resultado.ok) return setErroDoEmail(resultado.erro);
    setCodigo("");
    setErroDoCodigo("");
    setEspera(REENVIO_S);
    setEtapa("codigo");
  };

  const reenviar = async () => {
    if (espera > 0 || carregando) return;
    setCarregando(true);
    const resultado = await pedirCodigoAction(email);
    setCarregando(false);
    setCodigo("");
    setErroDoCodigo(resultado.ok ? "" : resultado.erro);
    if (resultado.ok) {
      setEspera(REENVIO_S);
      setNota("Pedido reenviado. Se você tem acesso, um novo código chega em instantes e o anterior deixa de valer.");
    }
    caixas.current[0]?.focus();
  };

  const conferir = async (valor: string) => {
    if (valor.length !== DIGITOS || carregando) return;
    setCarregando(true);
    setErroDoCodigo("");
    const resultado = await entrarComCodigoAction(email, valor);
    if (resultado.ok) {
      setConfirmado(true);
      window.location.assign("/");
      return;
    }
    setCarregando(false);
    setErroDoCodigo(resultado.erro);
    setTremor((n) => n + 1);
    setCodigo("");
    caixas.current[0]?.focus();
  };

  // Atualiza o código a partir de uma posição (digitação, colagem ou preenchimento automático do sistema).
  const preencher = (novo: string, foco: number) => {
    const limpo = novo.replace(/\D/g, "").slice(0, DIGITOS);
    setCodigo(limpo);
    caixas.current[Math.min(foco, DIGITOS - 1)]?.focus();
    if (limpo.length === DIGITOS) void conferir(limpo);
  };

  const digitar = (i: number, bruto: string) => {
    const digitado = bruto.replace(/\D/g, "");
    if (!digitado) return;
    if (digitado.length > 1) return preencher(codigo.slice(0, i) + digitado, i + digitado.length);
    const atual = codigo.padEnd(DIGITOS, " ").split("");
    atual[i] = digitado;
    preencher(atual.join("").replace(/ /g, ""), i + 1);
  };

  const tecla = (i: number, evento: React.KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === "Backspace") {
      evento.preventDefault();
      if (codigo[i]) setCodigo(codigo.slice(0, i) + codigo.slice(i + 1));
      else if (i > 0) {
        setCodigo(codigo.slice(0, i - 1) + codigo.slice(i));
        caixas.current[i - 1]?.focus();
      }
    } else if (evento.key === "ArrowLeft" && i > 0) caixas.current[i - 1]?.focus();
    else if (evento.key === "ArrowRight" && i < DIGITOS - 1) caixas.current[i + 1]?.focus();
  };

  const colar = (evento: React.ClipboardEvent) => {
    const texto = evento.clipboardData.getData("text").replace(/\D/g, "");
    if (!texto) return;
    evento.preventDefault();
    preencher(texto, texto.length);
  };

  const alerta = (tipo: "info" | "warning", texto: string) =>
    texto ? (
      <div className={`${s.alert} ${s[tipo]}`} role="status">
        {tipo === "info" ? <Info size={17} aria-hidden /> : <TriangleAlert size={17} aria-hidden />}
        <span>{texto}</span>
      </div>
    ) : null;

  return (
    <div className={s.login}>
      <aside className={s.brand}>
        <span className={`${s.deco} ${s.deco1}`} />
        <span className={`${s.deco} ${s.deco2}`} />
        <span className={`${s.deco} ${s.deco3}`} />
        <img src="/marca-principal-branco-small.png" alt="BR MED" width={150} height={34} />
        <div className={s.pitch}>
          <div className={s.eyebrow}>Painel do Cliente · NR-01</div>
          <h1>A jornada NR-01 da sua empresa, unidade por unidade.</h1>
          <p>Veja onde está cada demanda e o que depende de você. Sem senha para lembrar.</p>
          <ul className={s.features}>
            <li>
              <span className={s.tile}>
                <LayoutList size={19} aria-hidden />
              </span>
              Cada unidade da solicitação à entrega da AEP
            </li>
            <li>
              <span className={s.tile}>
                <MailCheck size={19} aria-hidden />
              </span>
              Acesso por código de uso único no e-mail
            </li>
          </ul>
        </div>
        <div className={s.legal}>
          <span>© {new Date().getFullYear()} BR MED</span>
          <Link href="/login/brmed">Acesso BR MED</Link>
        </div>
      </aside>

      <main className={s.panel}>
        {etapa === "email" ? (
          <form key="email" className={s.form} onSubmit={enviar} noValidate>
            <img className={s.mobileLogo} src="/marca-principal-cor-small.png" alt="BR MED" width={132} height={30} />
            <div className={s.head}>
              <h2>Acessar o painel</h2>
              <p>Informe o e-mail cadastrado pela BR MED. Vamos enviar um código de acesso.</p>
            </div>
            {alerta("warning", nota)}
            <div className={`${s.field} ${erroDoEmail ? s.fieldError : ""}`}>
              <label className={s.label} htmlFor="email">
                E-mail
              </label>
              <div className={s.control}>
                <span className={s.icon}>
                  <Mail size={18} aria-hidden />
                </span>
                <input
                  ref={campoEmail}
                  id="email"
                  className={s.input}
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  placeholder="nome@empresa.com.br"
                  value={email}
                  onChange={(evento) => {
                    setEmail(evento.target.value);
                    setErroDoEmail("");
                  }}
                  aria-invalid={Boolean(erroDoEmail)}
                  aria-describedby="email-erro"
                />
              </div>
              {erroDoEmail ? (
                <p className={s.erroDoCampo} id="email-erro" role="alert">
                  <AlertCircle size={13} aria-hidden /> <span>{erroDoEmail}</span>
                </p>
              ) : null}
            </div>
            <button type="submit" className={s.btn} disabled={carregando} aria-busy={carregando}>
              {carregando ? <Loader2 size={17} className={s.spin} aria-hidden /> : null}
              Enviar código
              {carregando ? null : <ArrowRight size={18} aria-hidden />}
            </button>
            <div className={s.trust}>
              <LockKeyhole size={15} aria-hidden />
              Sem senha: o acesso é só pelo código enviado ao seu e-mail.
            </div>
          </form>
        ) : (
          <form
            key="codigo"
            className={s.form}
            onSubmit={(evento) => {
              evento.preventDefault();
              void conferir(codigo);
            }}
          >
            <button
              type="button"
              className={s.linkBtn}
              onClick={() => {
                setNota("");
                setEtapa("email");
              }}
            >
              <ArrowLeft size={16} aria-hidden /> Trocar e-mail
            </button>
            <div className={s.head}>
              <h2>Confira seu e-mail</h2>
              <p>
                Se <strong>{email.trim().toLowerCase()}</strong> tiver acesso ao painel, um código de 6 dígitos chega em instantes.
              </p>
            </div>
            {alerta("info", nota)}
            <div key={tremor} className={`${s.otp} ${erroDoCodigo ? s.otpError : ""}`} role="group" aria-label="Código de 6 dígitos">
              {Array.from({ length: DIGITOS }, (_, i) => (
                <span key={i} style={{ display: "contents" }}>
                  {i === 3 ? <span className={s.sep} aria-hidden /> : null}
                  <input
                    ref={(el) => {
                      caixas.current[i] = el;
                    }}
                    className={`${s.box} ${codigo[i] ? s.boxFilled : ""}`}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={i === 0 ? "one-time-code" : "off"}
                    maxLength={i === 0 ? DIGITOS : 1}
                    aria-label={`Dígito ${i + 1}`}
                    value={codigo[i] ?? ""}
                    disabled={carregando || confirmado}
                    onChange={(evento) => digitar(i, evento.target.value)}
                    onKeyDown={(evento) => tecla(i, evento)}
                    onPaste={colar}
                    onFocus={(evento) => evento.target.select()}
                  />
                </span>
              ))}
            </div>
            {erroDoCodigo ? (
              <div className={`${s.alert} ${s.danger}`} role="alert">
                <TriangleAlert size={17} aria-hidden />
                <span>{erroDoCodigo}</span>
              </div>
            ) : null}
            {confirmado ? (
              <div className={`${s.alert} ${s.success}`} role="status">
                <ShieldCheck size={19} aria-hidden />
                <span>Código confirmado. Abrindo o painel…</span>
              </div>
            ) : null}
            <button type="submit" className={s.btn} disabled={carregando || confirmado || codigo.length !== DIGITOS} aria-busy={carregando}>
              {carregando ? <Loader2 size={17} className={s.spin} aria-hidden /> : null}
              Entrar
            </button>
            <p className={s.resend}>
              Não recebeu?{" "}
              <button type="button" onClick={() => void reenviar()} disabled={espera > 0 || carregando}>
                {espera > 0 ? `Reenviar em ${espera}s` : "Reenviar código"}
              </button>
            </p>
            <div className={s.trust}>
              <Clock3 size={15} aria-hidden />O código vale por 10 minutos e só funciona uma vez.
            </div>
            <p className={s.nota}>Não chegou nada? Confira o lixo eletrônico. Só recebe código quem foi cadastrado pela BR MED.</p>
          </form>
        )}
      </main>
    </div>
  );
}
