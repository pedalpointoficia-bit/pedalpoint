import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Monitor,
  Shield,
  Smartphone,
  User,
} from 'lucide-react';
import type { AuthSession } from '../types';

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

function BackgroundBikes() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-[0.07]">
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
          className="absolute rounded-full bg-emerald-400/20 blur-[1px]"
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

interface LandingPageProps {
  onOperatorAccess: (session: AuthSession) => void;
  onAdminAccess?: (session: AuthSession) => void;
}

export function LandingPage({ onOperatorAccess, onAdminAccess }: LandingPageProps) {
  const [mode, setMode] = useState<'home' | 'operator' | 'admin'>('home');
  const [operatorUser, setOperatorUser] = useState('');
  const [operatorPass, setOperatorPass] = useState('');
  const [showOpPass, setShowOpPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ─── Estados do Painel Administrativo ─────────────────────────────────────────
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');

  const handleOperatorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!operatorUser.trim() || !operatorPass) {
      setError('Informe o usuário e a senha do operador.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/operator/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: operatorUser.trim().toLowerCase(),
          password: operatorPass,
        }),
      });
      const data = (await res.json()) as AuthSession & { error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Usuário ou senha do operador incorretos.');
        setLoading(false);
        return;
      }
      setLoading(false);
      onOperatorAccess(data);
    } catch {
      setError('Falha de conexão com o servidor PedalPoint.');
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    if (!adminUser.trim() || !adminPass) {
      setAdminError('Informe o usuário e a senha do painel administrativo.');
      return;
    }
    setAdminLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: adminUser.trim().toLowerCase(),
          password: adminPass,
        }),
      });
      const data = (await res.json()) as AuthSession & { error?: string };
      if (!res.ok || !data.token) {
        setAdminError(data.error || 'Usuário ou senha administrativa incorretos.');
        setAdminLoading(false);
        return;
      }
      setAdminLoading(false);
      if (onAdminAccess) {
        onAdminAccess(data);
      }
    } catch {
      setAdminError('Falha de conexão com o servidor PedalPoint.');
      setAdminLoading(false);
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
      `}</style>

      <div className="min-h-screen w-full bg-slate-900 flex flex-col lg:flex-row overflow-hidden font-sans">
        {/* LADO ESQUERDO: IDENTIDADE VISUAL PEDALPOINT */}
        <section className="relative flex-1 bg-gradient-to-br from-[#071746] via-[#0c246b] to-[#071330] text-white p-6 sm:p-10 lg:p-14 flex flex-col justify-between overflow-hidden min-h-[460px] lg:min-h-screen">
          <BackgroundBikes />
          <FloatingParticles />

          {/* Topo: Logo original e status */}
          <header className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img src="/icon.svg" alt="PedalPoint" className="w-9 h-9" draggable={false} />
              <span className="text-xl font-black tracking-tight text-white">
                Pedal<span className="text-emerald-400">Point</span>
              </span>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-emerald-300 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Sistema ativo</span>
            </div>
          </header>

          {/* Centro: Logo Original PedalPoint com Glow */}
          <div className="relative z-10 my-auto py-8 flex flex-col items-start max-w-lg">
            <div className="relative mb-6">
              <div
                className="absolute inset-[-8px] rounded-full bg-blue-400/20 pointer-events-none"
                style={{ animation: 'pulseRing 3s ease-out infinite' }}
              />
              <div
                className="absolute inset-[-8px] rounded-full bg-green-400/15 pointer-events-none"
                style={{ animation: 'pulseRing 3s ease-out infinite', animationDelay: '1.2s' }}
              />

              <div
                className="relative anim-bikeRide"
                style={{
                  filter:
                    'drop-shadow(0 0 20px rgba(0, 149, 217, 0.5)) drop-shadow(0 0 40px rgba(108, 194, 41, 0.3))',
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

            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black text-white tracking-tight leading-none">
              Pedal<span className="text-emerald-400">Point</span>
            </h1>

            <h2 className="text-lg sm:text-xl font-bold text-blue-100 mt-3 tracking-wide">
              Sistema de Gerenciamento de Bicicletário
            </h2>

            <p className="text-sm sm:text-base text-blue-200/80 mt-2 font-normal leading-relaxed">
              Guarde sua bicicleta com segurança • Acompanhe em tempo real
            </p>
          </div>

          <footer className="relative z-10 pt-4 flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              <span>Seguro</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Tempo Real</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
              <span>Mobile</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100">
              <FileText className="w-3.5 h-3.5 text-emerald-400" />
              <span>Comprovante</span>
            </div>
          </footer>
        </section>

        {/* LADO DIREITO: ACESSO DO OPERADOR E PAINEL ADMINISTRATIVO */}
        <section className="flex-1 bg-white flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-10 min-h-[500px]">
          <div className="w-full max-w-md mx-auto">
            {mode === 'home' && (
              <div className="anim-slideIn space-y-6">
                <div>
                  <span className="text-emerald-600 font-extrabold text-xs uppercase tracking-widest block mb-1">
                    BEM-VINDO AO SISTEMA
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                    Acesso ao Bicicletário
                  </h2>
                  <p className="text-slate-500 text-sm mt-1">
                    Selecione o tipo de acesso para gerenciar ou operar o sistema.
                  </p>
                </div>

                {/* Cards de Acesso: Operador e Painel Administrativo */}
                <div className="space-y-3.5 pt-2">
                  {/* Card 1: Acesso do Operador (Sistema) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setMode('operator');
                      setError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setMode('operator');
                        setError('');
                      }
                    }}
                    className="group relative flex items-center justify-between p-5 sm:p-6 rounded-2xl bg-white border-2 border-slate-200/90 shadow-sm hover:shadow-xl hover:border-emerald-400 transition-all duration-300 cursor-pointer hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors duration-300 shadow-xs shrink-0">
                        <Monitor className="w-7 h-7 stroke-[2.2]" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-lg leading-snug">
                          Acesso do Operador <span className="text-emerald-600 font-bold">(Sistema)</span>
                        </h3>
                        <p className="text-slate-500 text-sm mt-0.5">
                          Entrada e saída de bicicletas
                        </p>
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 mt-2 group-hover:text-emerald-700">
                          Entrar no Sistema
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Painel do Gestor */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setMode('admin');
                      setAdminError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setMode('admin');
                        setAdminError('');
                      }
                    }}
                    className="group relative flex items-center justify-between p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-white to-indigo-50/40 border-2 border-indigo-100 shadow-sm hover:shadow-xl hover:border-indigo-500 transition-all duration-300 cursor-pointer hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white flex items-center justify-center group-hover:from-indigo-500 group-hover:to-purple-600 transition-all duration-300 shadow-md shadow-indigo-200 shrink-0">
                        <Shield className="w-7 h-7 stroke-[2]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <h3 className="font-extrabold text-slate-900 text-lg leading-snug">
                            Painel do Gestor
                          </h3>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 uppercase tracking-wider border border-indigo-200">
                            Gestão
                          </span>
                        </div>
                        <p className="text-slate-500 text-sm mt-0.5">
                          Relatórios, equipe, faturamento e configurações
                        </p>
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 mt-2 group-hover:text-indigo-700">
                          Acessar Painel do Gestor
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-slate-600 text-xs leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Operação e Gestão:</strong> utilize as credenciais do operador para movimentação de bicicletas ou as credenciais do gestor cadastradas pelo proprietário para acesso completo ao painel.
                    </span>
                  </div>
                </div>
              </div>
            )}

            {mode === 'operator' && (
              <div className="anim-slideIn space-y-6">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('home');
                      setError('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-700 transition-colors mb-3 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Voltar
                  </button>

                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-bold mb-2">
                    <Monitor className="w-3.5 h-3.5" />
                    Acesso Operacional
                  </div>

                  <h2 className="text-3xl font-black text-slate-900 tracking-tight">
                    Entrar no Sistema
                  </h2>
                  <p className="text-slate-500 text-sm mt-1">
                    Digite o login e senha do operador para registrar entradas e saídas.
                  </p>
                </div>

                <form onSubmit={handleOperatorLogin} className="space-y-4">
                  {error && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                      <span>⚠️</span>
                      <span>{error}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Usuário do Operador
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        autoFocus
                        value={operatorUser}
                        onChange={(e) => setOperatorUser(e.target.value)}
                        placeholder="Ex: funcionario01"
                        autoComplete="username"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Senha de Acesso
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showOpPass ? 'text' : 'password'}
                        required
                        value={operatorPass}
                        onChange={(e) => setOperatorPass(e.target.value)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        className="w-full pl-10 pr-12 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOpPass(!showOpPass)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                        title={showOpPass ? 'Ocultar senha' : 'Ver senha'}
                      >
                        {showOpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/30 transition-all duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                        <span>Entrando no Sistema...</span>
                      </>
                    ) : (
                      <span>Entrar no Sistema</span>
                    )}
                  </button>
                </form>

                <p className="text-center text-xs text-slate-400 pt-2">
                  Credenciais gerenciadas exclusivamente pela administração.
                </p>
              </div>
            )}

            {mode === 'admin' && (
              <div className="anim-slideIn space-y-6">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('home');
                      setAdminError('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-700 transition-colors mb-3 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Voltar
                  </button>

                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">
                    <Shield className="w-3.5 h-3.5" />
                    Acesso do Gestor
                  </div>

                  <h2 className="text-3xl font-black text-slate-900 tracking-tight">
                    Painel do Gestor
                  </h2>
                  <p className="text-slate-500 text-sm mt-1">
                    Informe suas credenciais de gestor cadastradas pelo proprietário do sistema.
                  </p>
                </div>

                <form onSubmit={handleAdminLogin} className="space-y-4">
                  {adminError && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                      <span>⚠️</span>
                      <span>{adminError}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Usuário Administrativo
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        autoFocus
                        value={adminUser}
                        onChange={(e) => setAdminUser(e.target.value)}
                        placeholder="Ex: @administrativo ou admin"
                        autoComplete="username"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Senha Administrativa
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        value={adminPass}
                        onChange={(e) => setAdminPass(e.target.value)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        className="w-full pl-10 pr-12 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPass(!showAdminPass)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                        title={showAdminPass ? 'Ocultar senha' : 'Ver senha'}
                      >
                        {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={adminLoading}
                    className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 transition-all duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                  >
                    {adminLoading ? (
                      <>
                        <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                        <span>Acessando Painel...</span>
                      </>
                    ) : (
                      <span>Acessar Painel do Gestor</span>
                    )}
                  </button>
                </form>

                <p className="text-center text-xs text-slate-400 pt-2">
                  Credenciais de gestor são configuradas exclusivamente pelo proprietário do sistema.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
