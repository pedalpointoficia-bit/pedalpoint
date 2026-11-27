import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import type { AuthSession } from '../types';

// ─── Logo Oficial do Google em SVG ──────────────────────────────────────────
function GoogleLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

// ─── Silhueta de bicicleta decorativa para o fundo ──────────────────────────
function BikeSVG({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 120" className={className} xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="45" cy="80" r="30" stroke="currentColor" strokeWidth="4.5" />
      <circle cx="45" cy="80" r="23" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
      <circle cx="155" cy="80" r="30" stroke="currentColor" strokeWidth="4.5" />
      <circle cx="155" cy="80" r="23" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
      <line x1="45" y1="80" x2="100" y2="40" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="100" y1="40" x2="155" y2="80" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="100" y1="40" x2="100" y2="80" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="100" y1="80" x2="45" y2="80" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="155" y1="80" x2="150" y2="42" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="140" y1="38" x2="162" y2="38" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="163" cy="38" r="2.5" fill="currentColor" />
      <line x1="100" y1="40" x2="95" y2="20" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <line x1="82" y1="18" x2="108" y2="18" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="100" cy="80" r="7" stroke="currentColor" strokeWidth="2.5" fill="currentColor" fillOpacity="0.3" />
    </svg>
  );
}

// ─── Bicicleta animada com rodas e pedivela girando para o botão Entrar ─────
function AnimatedPedalBikeIcon({ className = 'w-8 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 46 28"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden="true"
    >
      {/* Linhas de velocidade / vento atrás da bike */}
      <g className="pedal-wind" stroke="#6ee7b7" strokeWidth="1.6" strokeLinecap="round">
        <line x1="2" y1="11" x2="7.5" y2="11" />
        <line x1="1" y1="15.5" x2="6" y2="15.5" opacity="0.75" />
        <line x1="3.5" y1="20" x2="7.5" y2="20" opacity="0.55" />
      </g>

      {/* Roda traseira */}
      <g transform="translate(14, 19.5)">
        <circle cx="0" cy="0" r="6" stroke="currentColor" strokeWidth="2.1" />
        <g className="pedal-wheel" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.85">
          <line x1="-5" y1="0" x2="5" y2="0" />
          <line x1="0" y1="-5" x2="0" y2="5" />
          <line x1="-3.5" y1="-3.5" x2="3.5" y2="3.5" />
          <line x1="-3.5" y1="3.5" x2="3.5" y2="-3.5" />
        </g>
        <circle cx="0" cy="0" r="1.4" fill="#34d399" />
      </g>

      {/* Roda dianteira */}
      <g transform="translate(37, 19.5)">
        <circle cx="0" cy="0" r="6" stroke="currentColor" strokeWidth="2.1" />
        <g className="pedal-wheel" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.85">
          <line x1="-5" y1="0" x2="5" y2="0" />
          <line x1="0" y1="-5" x2="0" y2="5" />
          <line x1="-3.5" y1="-3.5" x2="3.5" y2="3.5" />
          <line x1="-3.5" y1="3.5" x2="3.5" y2="-3.5" />
        </g>
        <circle cx="0" cy="0" r="1.4" fill="#38bdf8" />
      </g>

      {/* Chassi, selim, guidão e pedais com leve suspensão */}
      <g className="pedal-chassis">
        {/* Quadro */}
        <path
          d="M14 19.5 L21 10.5 H31.5 L24 19.5 Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Garfo dianteiro */}
        <path
          d="M37 19.5 L30.5 7.5 H27.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Guidão esportivo */}
        <path
          d="M30.5 7.5 C32.5 7.5 34 8.5 34 10"
          stroke="#38bdf8"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Canote e selim */}
        <path
          d="M21 10.5 L19.5 7.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <line x1="16.5" y1="7" x2="22" y2="7" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" />

        {/* Movimento central / pedais giratórios */}
        <g transform="translate(24, 19.5)">
          <circle cx="0" cy="0" r="2.2" fill="#34d399" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" />
          <g className="pedal-wheel">
            <line x1="0" y1="-3.6" x2="0" y2="3.6" stroke="#6ee7b7" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="-1.3" y1="-3.6" x2="1.3" y2="-3.6" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="-1.3" y1="3.6" x2="1.3" y2="3.6" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        </g>
      </g>
    </svg>
  );
}

function BackgroundBikes() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-[0.06]">
      <div className="absolute -top-10 -right-20 w-[420px] text-white rotate-[-15deg]">
        <BikeSVG />
      </div>
      <div className="absolute top-1/3 -left-28 w-[500px] text-white rotate-[12deg]">
        <BikeSVG />
      </div>
      <div className="absolute -bottom-16 right-10 w-[380px] text-white rotate-[-8deg]">
        <BikeSVG />
      </div>
    </div>
  );
}

function FloatingParticles() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {Array.from({ length: 15 }).map((_, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-purple-400/25 blur-[1px]"
          style={{
            width: ((i % 3) + 1) * 6 + 'px',
            height: ((i % 3) + 1) * 6 + 'px',
            left: `${(i * 7 + 5) % 95}%`,
            top: `${(i * 11 + 8) % 90}%`,
            animation: `floatUp ${8 + (i % 5) * 2}s ease-in-out infinite`,
            animationDelay: `${(i % 4) * 1.5}s`,
          }}
        />
      ))}
    </div>
  );
}

export const OFFICIAL_OWNER_GOOGLE_EMAIL = 'pedalpoint.oficia@gmail.com';

interface OwnerAuthPageProps {
  needsSetup: boolean;
  operatorBlocked: boolean;
  blockedMessage?: string;
  onAuthenticated: (session: AuthSession) => void;
  onGoToOperatorLogin: () => void;
}

type AuthStep =
  | { kind: 'step1' }
  | {
    kind: 'google_setup';
    challengeId: string;
    accountName: string;
    fullName: string;
  }
  | {
    kind: 'google_verify';
    challengeId: string;
    accountName: string;
    fullName: string;
    googleEmail: string;
  };

export function OwnerAuthPage({
  needsSetup,
  operatorBlocked,
  blockedMessage,
  onAuthenticated,
  onGoToOperatorLogin,
}: OwnerAuthPageProps) {
  const [step, setStep] = useState<AuthStep>({ kind: 'step1' });
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('Proprietário PedalPoint');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Segunda etapa: Conta Google
  const [googleEmailInput, setGoogleEmailInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
  }, [step.kind]);

  // Se sessão de operador tentou acessar /acesso-restrito -> Tela explícita de bloqueio 403
  if (operatorBlocked) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-br from-[#071746] via-[#0b1f5c] to-[#050d26] flex items-center justify-center p-6 font-sans">
        <div className="w-full max-w-md bg-slate-900/95 backdrop-blur-xl border border-rose-500/40 rounded-3xl shadow-2xl p-8 text-center text-white space-y-5">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-300 text-xs font-extrabold tracking-wider uppercase">
            HTTP 403 · Acesso Negado
          </div>

          <h1 className="text-2xl font-black tracking-tight">
            Área Restrita ao Proprietário
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed">
            {blockedMessage ||
              'Você está autenticado como Operador. Perfis operacionais não têm permissão para acessar o Painel Administrativo ou rotas restritas.'}
          </p>

          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 text-xs text-slate-400">
            Esta tentativa de acesso foi registrada no log de auditoria e segurança.
          </div>

          <button
            type="button"
            onClick={onGoToOperatorLogin}
            className="w-full py-3.5 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao Sistema Operacional
          </button>
        </div>
      </div>
    );
  }

  // Etapa 1: Login e senha exclusivos do proprietário (ou setup inicial)
  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Informe o login e a senha exclusivos do proprietário.');
      return;
    }

    if (needsSetup) {
      if (password.length < 6) {
        setError('A senha do proprietário deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas digitadas não conferem.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/owner/setup' : '/api/owner/login-step1';
      const payload = needsSetup
        ? { username: username.trim().toLowerCase(), fullName: fullName.trim(), password }
        : { username: username.trim().toLowerCase(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        step?: 'google_setup_required' | 'google_auth_required' | 'totp_setup_required' | 'totp_required';
        challengeId?: string;
        googleEmail?: string;
        accountName?: string;
        fullName?: string;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || 'Credenciais do proprietário inválidas.');
        setLoading(false);
        return;
      }

      if (data.step === 'google_setup_required' && data.challengeId) {
        setPassword('');
        setConfirmPassword('');
        setGoogleEmailInput('');
        setStep({
          kind: 'google_setup',
          challengeId: data.challengeId,
          accountName: data.accountName || username.trim(),
          fullName: data.fullName || 'Proprietário',
        });
      } else if (data.step === 'google_auth_required' && data.challengeId) {
        setPassword('');
        setStep({
          kind: 'google_verify',
          challengeId: data.challengeId,
          accountName: data.accountName || username.trim(),
          fullName: data.fullName || 'Proprietário',
          googleEmail: data.googleEmail || '',
        });
      } else {
        // Fallback para primeiro acesso sem conta Google pré-cadastrada
        setPassword('');
        setGoogleEmailInput('');
        setStep({
          kind: 'google_setup',
          challengeId: data.challengeId || 'temp',
          accountName: data.accountName || username.trim(),
          fullName: data.fullName || 'Proprietário',
        });
      }
    } catch {
      setError('Falha de comunicação segura com o servidor PedalPoint.');
    } finally {
      setLoading(false);
    }
  };

  // Etapa 2A: Cadastrar a Conta Google do Dono
  const handleGoogleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step.kind !== 'google_setup') return;

    const clean = googleEmailInput.trim().toLowerCase();
    if (!clean || !clean.includes('@') || clean.length < 5) {
      setError('Informe um e-mail de Conta Google válido (ex: proprietario@gmail.com).');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/owner/google/setup-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          challengeId: step.challengeId,
          googleEmail: clean,
        }),
      });

      const data = (await res.json()) as AuthSession & { error?: string };

      if (!res.ok || !data.token || !data.twoFactorVerified) {
        setError(data.error || 'Falha ao cadastrar a Conta Google do proprietário.');
        if (res.status === 429 || (data.error && data.error.includes('Refaça'))) {
          setStep({ kind: 'step1' });
        }
        setLoading(false);
        return;
      }

      onAuthenticated(data);
    } catch {
      setError('Erro de conexão ao vincular a Conta Google.');
    } finally {
      setLoading(false);
    }
  };

  // Etapa 2B: Confirmar com a Conta Google Cadastrada pelo Dono
  const handleGoogleVerifySubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (step.kind !== 'google_verify') return;

    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/owner/google/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          challengeId: step.challengeId,
          googleEmail: step.googleEmail,
        }),
      });

      const data = (await res.json()) as AuthSession & { error?: string };

      if (!res.ok || !data.token || !data.twoFactorVerified) {
        setError(data.error || 'A confirmação com a Conta Google falhou.');
        if (res.status === 429 || (data.error && data.error.includes('Refaça'))) {
          setStep({ kind: 'step1' });
        }
        setLoading(false);
        return;
      }

      onAuthenticated(data);
    } catch {
      setError('Erro de conexão ao validar com a Conta Google.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style>{`
        @keyframes floatUp {
          0%, 100% { transform: translateY(0) scale(1); opacity: 0.15; }
          50% { transform: translateY(-25px) scale(1.15); opacity: 0.35; }
        }
        @keyframes bikeFloat {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          25% { transform: translateY(-3px) rotate(-1deg); }
          75% { transform: translateY(3px) rotate(1deg); }
        }
        @keyframes pulseRing {
          0% { transform: scale(0.9); opacity: 0.8; }
          100% { transform: scale(1.6); opacity: 0; }
        }
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(25px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .anim-slideIn {
          animation: slideInRight 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .anim-bikeRide {
          animation: bikeFloat 3.5s ease-in-out infinite;
        }
        @keyframes pedalWheelSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes pedalBikeBounce {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-1.2px); }
        }
        @keyframes bikeLaneMove {
          from { background-position: 0 0; }
          to { background-position: -32px 0; }
        }
        @keyframes bikeWindDash {
          0%, 100% { opacity: 0.35; transform: translateX(0); }
          50% { opacity: 0.95; transform: translateX(-2.5px); }
        }
        @keyframes btnSheenSweep {
          0% { transform: translateX(-130%) skewX(-20deg); }
          40%, 100% { transform: translateX(240%) skewX(-20deg); }
        }
        .pedal-enter-btn .pedal-wheel {
          animation: pedalWheelSpin 2.6s linear infinite;
        }
        .pedal-enter-btn:hover:not(:disabled) .pedal-wheel {
          animation-duration: 0.8s;
        }
        .pedal-enter-btn[data-loading="true"] .pedal-wheel {
          animation-duration: 0.5s;
        }
        .pedal-enter-btn .pedal-chassis {
          animation: pedalBikeBounce 1.4s ease-in-out infinite;
        }
        .pedal-enter-btn:hover:not(:disabled) .pedal-chassis {
          animation-duration: 0.45s;
        }
        .pedal-enter-btn[data-loading="true"] .pedal-chassis {
          animation-duration: 0.32s;
        }
        .pedal-enter-btn .pedal-lane {
          background-image: repeating-linear-gradient(
            90deg,
            #34d399 0px,
            #34d399 10px,
            transparent 10px,
            transparent 18px,
            #38bdf8 18px,
            #38bdf8 26px,
            transparent 26px,
            transparent 32px
          );
          background-size: 32px 100%;
          animation: bikeLaneMove 1.8s linear infinite;
        }
        .pedal-enter-btn:hover:not(:disabled) .pedal-lane {
          animation-duration: 0.65s;
        }
        .pedal-enter-btn[data-loading="true"] .pedal-lane {
          animation-duration: 0.4s;
        }
        .pedal-enter-btn .pedal-wind {
          animation: bikeWindDash 1.4s ease-in-out infinite;
        }
        .pedal-enter-btn:hover:not(:disabled) .pedal-wind,
        .pedal-enter-btn[data-loading="true"] .pedal-wind {
          animation-duration: 0.48s;
        }
        .pedal-enter-btn .pedal-sheen {
          animation: btnSheenSweep 4.8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .pedal-enter-btn .pedal-wheel,
          .pedal-enter-btn .pedal-chassis,
          .pedal-enter-btn .pedal-lane,
          .pedal-enter-btn .pedal-wind,
          .pedal-enter-btn .pedal-sheen {
            animation: none !important;
          }
        }
      `}</style>

      <div className="min-h-screen w-full bg-slate-900 flex flex-col lg:flex-row overflow-hidden font-sans">
        {/* LADO ESQUERDO: IDENTIDADE VISUAL EXCLUSIVA DO PROPRIETÁRIO (TELA CHEIA) */}
        <section className="relative flex-1 bg-gradient-to-br from-[#06143c] via-[#0b2160] to-[#140b2f] text-white p-6 sm:p-10 lg:p-14 flex flex-col justify-between overflow-hidden min-h-[460px] lg:min-h-screen">
          <BackgroundBikes />
          <FloatingParticles />

          {/* Topo: Logo original e status de segurança */}
          <header className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img src="/icon.svg" alt="PedalPoint" className="w-9 h-9" draggable={false} />
              <span className="text-xl font-black tracking-tight text-white">
                Pedal<span className="text-emerald-400">Point</span>
              </span>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-500/20 backdrop-blur-md border border-purple-400/30 text-xs font-semibold text-purple-200 shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Painel do Proprietário</span>
            </div>
          </header>

          {/* Centro: Logo Original com Glow e Apresentação do Acesso Restrito */}
          <div className="relative z-10 my-auto py-8 flex flex-col items-start max-w-lg">
            <div className="relative mb-6">
              <div
                className="absolute inset-[-8px] rounded-full bg-blue-400/20 pointer-events-none"
                style={{ animation: 'pulseRing 3s ease-out infinite' }}
              />
              <div
                className="absolute inset-[-8px] rounded-full bg-purple-400/20 pointer-events-none"
                style={{ animation: 'pulseRing 3s ease-out infinite', animationDelay: '1.2s' }}
              />

              <div
                className="relative anim-bikeRide"
                style={{
                  filter:
                    'drop-shadow(0 0 20px rgba(0, 149, 217, 0.5)) drop-shadow(0 0 40px rgba(168, 85, 247, 0.4))',
                }}
              >
                <img
                  src="/icon.svg"
                  alt="PedalPoint Logo"
                  className="w-28 h-28 sm:w-36 sm:h-36"
                  draggable={false}
                />
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/25 border border-purple-400/40 text-purple-200 text-xs font-bold uppercase tracking-widest mb-3">
              Área Restrita do Proprietário
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-tight">
              Acesso Exclusivo do Proprietário
            </h1>


          </div>

          {/* Rodapé com badges de segurança */}
          <footer className="relative z-10 pt-4 flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Ambiente Isolado</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              <span>Controle Total</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              <span>Sessões Revogáveis</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Auditoria Ativa</span>
            </div>
          </footer>
        </section>

        {/* LADO DIREITO: FORMULÁRIO DAS ETAPAS EM TELA CHEIA */}
        <section className="flex-1 bg-white flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-10 min-h-[500px] lg:min-h-screen">
          <div className="w-full max-w-md mx-auto">
            {/* ─── ETAPA 1: LOGIN E SENHA ───────────────────────────────────── */}
            {step.kind === 'step1' && (
              <div className="anim-slideIn space-y-6">
                <div>
                  <span className="text-purple-700 font-extrabold text-xs uppercase tracking-widest block mb-1">
                    {needsSetup ? 'CONFIGURAÇÃO INICIAL SEGURA' : 'ETAPA 1 DE 2'}
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                    {needsSetup ? 'Criar Conta do Proprietário' : 'Identificação Administrativa'}
                  </h2>
                  <p className="text-slate-500 text-sm mt-1">
                    {needsSetup
                      ? 'Defina o usuário e senha do proprietário para acessar o Painel Administrativo PedalPoint.'
                      : 'Informe seu login e senha de proprietário para acessar o Painel Administrativo PedalPoint.'}
                  </p>
                </div>

                {error && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleStep1Submit} className="space-y-4">
                  {needsSetup && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Nome do Proprietário
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-purple-600 transition-all"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Login Exclusivo do Proprietário
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        autoFocus
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Login do proprietário"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-purple-600 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Senha Exclusiva
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-12 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-purple-600 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors"
                        title={showPass ? 'Ocultar senha' : 'Ver senha'}
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {needsSetup && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Confirmar Senha
                      </label>
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-purple-600 transition-all"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    data-loading={loading ? 'true' : 'false'}
                    className="pedal-enter-btn group relative w-full overflow-hidden py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#1e1b4b] via-purple-700 to-indigo-700 hover:from-indigo-700 hover:via-purple-600 hover:to-blue-700 text-white font-extrabold text-sm tracking-wide shadow-lg shadow-purple-700/30 hover:shadow-xl hover:shadow-indigo-600/35 border border-purple-400/30 transition-all duration-300 disabled:opacity-75 cursor-pointer flex items-center justify-center gap-3 hover:-translate-y-0.5 active:translate-y-0"
                  >
                    {/* Reflexo luminoso contínuo */}
                    <span
                      aria-hidden="true"
                      className="pedal-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                    />

                    {/* Bicicleta animada com rodas, pedivela e linhas de velocidade */}
                    <span className="relative z-10 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-1">
                      <AnimatedPedalBikeIcon className="w-9 h-5 text-white drop-shadow-[0_1px_4px_rgba(52,211,153,0.45)]" />
                    </span>

                    <span className="relative z-10">
                      {loading ? 'Validando credenciais...' : 'Entrar'}
                    </span>

                    {!loading && (
                      <ArrowRight className="relative z-10 w-4 h-4 text-emerald-300 transition-transform duration-300 group-hover:translate-x-1.5" />
                    )}

                    {/* Faixa de ciclovia animada na base do botão */}
                    <span
                      aria-hidden="true"
                      className="pedal-lane pointer-events-none absolute bottom-0 left-0 right-0 h-[3px] opacity-90"
                    />
                  </button>
                </form>

                <div className="pt-2">
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-dashed border-purple-200 bg-purple-50/60 text-purple-900 text-xs leading-relaxed">
                    <span className="shrink-0 mt-0.5 text-base">🚲</span>
                    <span>
                      <strong>Painel Administrativo PedalPoint:</strong> gerencie bicicletários, gestores, cobranças, registros de bicicletas e relatórios completos — tudo em um único lugar.
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* ─── ETAPA 2A: CADASTRAR CONTA GOOGLE DO DONO ─────────────────── */}
            {step.kind === 'google_setup' && (
              <div className="anim-slideIn space-y-6">
                <div>
                  <button
                    type="button"
                    onClick={() => setStep({ kind: 'step1' })}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-purple-700 mb-3 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Voltar
                  </button>

                  <span className="text-emerald-700 font-extrabold text-xs uppercase tracking-widest block mb-1">
                    ETAPA 2 DE 2 · CADASTRAR CONTA GOOGLE
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    Vincular Conta Google Oficial
                  </h2>
                  <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                    Para proteger o Painel do Dono, informe a Conta Google que será vinculada ao usuário <strong>@{step.accountName}</strong> para confirmação da 2ª etapa.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleGoogleSetupSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      E-mail da sua Conta Google
                    </label>
                    <div className="relative">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                        <GoogleLogo className="w-5 h-5" />
                      </div>
                      <input
                        type="email"
                        required
                        autoFocus
                        value={googleEmailInput}
                        onChange={(e) => setGoogleEmailInput(e.target.value)}
                        placeholder="exemplo@gmail.com"
                        className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-purple-600 transition-all"
                      />
                    </div>
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Esta Conta Google será exigida exclusivamente para liberar o Painel do Dono.
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !googleEmailInput.trim()}
                    className="w-full py-3.5 px-6 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border-2 border-slate-300 font-bold text-sm shadow-md transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-3 hover:-translate-y-0.5 active:translate-y-0 hover:border-purple-600 hover:shadow-purple-500/10"
                  >
                    <GoogleLogo className="w-5 h-5" />
                    <span>{loading ? 'Cadastrando Conta Google...' : 'Cadastrar Conta Google e Acessar Painel'}</span>
                  </button>
                </form>
              </div>
            )}

            {/* ─── ETAPA 2B: CONFIRMAÇÃO COM CONTA GOOGLE CADASTRADA ──────────── */}
            {step.kind === 'google_verify' && (
              <div className="anim-slideIn space-y-6">
                <div>
                  <button
                    type="button"
                    onClick={() => setStep({ kind: 'step1' })}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-purple-700 mb-3 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Trocar usuário
                  </button>

                  <span className="text-purple-700 font-extrabold text-xs uppercase tracking-widest block mb-1">
                    ETAPA 2 DE 2 · CONTA GOOGLE OFICIAL DO DONO
                  </span>
                  <h2 className="text-3xl font-black text-slate-900 tracking-tight">
                    Autenticação do Proprietário
                  </h2>
                  <p className="text-slate-500 text-sm mt-1">
                    Olá, <strong>{step.fullName}</strong>. Para concluir seu acesso seguro ao Painel Administrativo, confirme a sua <strong>Conta Google oficial cadastrada</strong>.
                  </p>
                </div>

                {error && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Card de Identidade da Conta Google Oficial */}
                <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50 to-purple-50/40 border border-slate-200 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <GoogleLogo className="w-5 h-5" />
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Conta Oficial do Dono</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                      ● Exclusivo
                    </span>
                  </div>

                  <div className="p-3.5 bg-white rounded-xl border border-slate-200 text-slate-900 font-mono text-sm font-bold flex items-center gap-2 shadow-xs">
                    <Mail className="w-4 h-4 text-purple-600 shrink-0" />
                    <span className="truncate">{OFFICIAL_OWNER_GOOGLE_EMAIL}</span>
                  </div>

                  <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200 text-[11px] text-purple-900 leading-relaxed font-medium">
                    🛡️ <strong>Segurança Restrita:</strong> Somente a Conta Google oficial <strong>{OFFICIAL_OWNER_GOOGLE_EMAIL}</strong> tem permissão para liberar o Painel Administrativo. Qualquer outro e-mail é recusado automaticamente pelo sistema.
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => void handleGoogleVerifySubmit()}
                    disabled={loading}
                    className="w-full py-4 px-6 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border-2 border-slate-300 font-extrabold text-sm shadow-md transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-3 hover:-translate-y-0.5 active:translate-y-0 hover:border-purple-600 hover:shadow-purple-500/10"
                  >
                    <GoogleLogo className="w-5 h-5" />
                    <span>{loading ? 'Confirmando com Google...' : `Confirmar com ${OFFICIAL_OWNER_GOOGLE_EMAIL}`}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
