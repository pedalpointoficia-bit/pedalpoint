import React, { useMemo, useState } from 'react';
import {
  Ban,
  Bike,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  History,
  Lock,
  Mail,
  Monitor,
  Pause,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import type { BikeRecord, ManagerAccountRecord, PricingSettings } from '../types';
import {
  evaluatePasswordStrength,
  generateStrongPassword,
  getBillingStatusBadgeClass,
} from '../lib/billing';
import { formatCurrencyBRL, formatDateBR, formatPhoneBR, getParkedHours } from '../lib/formatters';
import { AnimatedDeleteButton } from './AnimatedDeleteButton';

interface OwnerManagersTabProps {
  token: string;
  managers: ManagerAccountRecord[];
  bikes: BikeRecord[];
  settings: PricingSettings | null;
  onRefreshAll: () => Promise<void>;
  onOpenPayModal: (managerId: string) => void;
  onOpenHistoryModal: (manager: ManagerAccountRecord) => void;
  onToggleBlock: (manager: ManagerAccountRecord) => Promise<void>;
}

function PasswordStrengthMeter({ password }: { password: string }) {
  const result = evaluatePasswordStrength(password);
  return (
    <div className="mt-1.5 space-y-1">
      <div className="grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((lvl) => (
          <div
            key={lvl}
            className={`h-1.5 rounded-full transition-colors ${result.score >= lvl ? result.barColor : 'bg-slate-200'}`}
          />
        ))}
      </div>
      <div className={`text-[10px] font-bold ${result.textColor}`}>Força da senha: {result.label}</div>
    </div>
  );
}

function CopyTextButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={() => {
        if (!text) return;
        void navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
      className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
      title={`Copiar ${label}`}
    >
      {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
      {copied ? 'Copiado!' : label}
    </button>
  );
}

export const OwnerManagersTab: React.FC<OwnerManagersTabProps> = ({
  token,
  managers,
  bikes,
  settings,
  onRefreshAll,
  onOpenPayModal,
  onOpenHistoryModal,
  onToggleBlock,
}) => {
  const [subTab, setSubTab] = useState<'accesses' | 'bikes'>('accesses');

  // Dados do Bicicletário + Gestor (Cobrança SaaS)
  const [stationName, setStationName] = useState('');
  const [address, setAddress] = useState('');
  const [managerName, setManagerName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [plan, setPlan] = useState('Mensal');
  const [monthlyFee, setMonthlyFee] = useState('99.90');
  const [dueDay, setDueDay] = useState('10');

  // Bloco Verde: Operador
  const [opFullName, setOpFullName] = useState('');
  const [opUsername, setOpUsername] = useState('');
  const [opPassword, setOpPassword] = useState('');
  const [showOpPass, setShowOpPass] = useState(false);

  // Bloco Roxo: Painel Administrativo / Gestor
  const [adFullName, setAdFullName] = useState('');
  const [adUsername, setAdUsername] = useState('');
  const [adPassword, setAdPassword] = useState('');
  const [adGoogleEmail, setAdGoogleEmail] = useState('');
  const [showAdPass, setShowAdPass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingManager, setEditingManager] = useState<ManagerAccountRecord | null>(null);
  const [editForm, setEditForm] = useState({
    stationName: '',
    address: '',
    managerName: '',
    whatsapp: '',
    email: '',
    plan: 'Mensal',
    monthlyFee: '99.90',
    dueDay: '10',
    nextDueDate: '',
    opFullName: '',
    opUsername: '',
    opPassword: '',
    mgrFullName: '',
    mgrUsername: '',
    mgrPassword: '',
    mgrGoogleEmail: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const headers = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }, [token]);

  const guardadas = useMemo(() => bikes.filter((b) => b.status === 'Guardada'), [bikes]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (!stationName.trim()) {
      setMsg({ type: 'err', text: 'Informe o Nome do Bicicletário.' });
      return;
    }

    const effectiveManagerName = managerName.trim() || adFullName.trim();
    if (!effectiveManagerName) {
      setMsg({ type: 'err', text: 'Informe o Nome do Gestor responsável.' });
      return;
    }

    const hasOp = Boolean(opUsername.trim() || opPassword || opFullName.trim());
    const hasAd = Boolean(adUsername.trim() || adPassword || adFullName.trim());

    if (!hasOp && !hasAd) {
      setMsg({ type: 'err', text: 'Preencha pelo menos um acesso (Operador ou Painel do Gestor).' });
      return;
    }
    if (hasOp && (!opUsername.trim() || opUsername.trim().length < 3 || opPassword.length < 6)) {
      setMsg({ type: 'err', text: 'Informe Login (mín. 3) e Senha (mín. 6) válidos para o Operador.' });
      return;
    }
    if (hasAd && (!adUsername.trim() || adUsername.trim().length < 3 || adPassword.length < 6)) {
      setMsg({ type: 'err', text: 'Informe Login (mín. 3) e Senha (mín. 6) válidos para o Painel do Gestor.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/owner/managers', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          stationName: stationName.trim(),
          address: address.trim(),
          managerName: effectiveManagerName,
          whatsapp: whatsapp.trim(),
          email: email.trim().toLowerCase(),
          plan: plan.trim() || 'Mensal',
          monthlyFee: Number(monthlyFee) || 99.9,
          dueDay: Number(dueDay) || 10,
          operator: hasOp
            ? {
                fullName: opFullName.trim() || 'Operador',
                username: opUsername.trim().toLowerCase(),
                password: opPassword,
              }
            : null,
          managerAccess: hasAd
            ? {
                fullName: adFullName.trim() || effectiveManagerName,
                username: adUsername.trim().toLowerCase(),
                password: adPassword,
                googleEmail: adGoogleEmail.trim().toLowerCase() || email.trim().toLowerCase(),
              }
            : null,
        }),
      });
      const data = (await res.json()) as { error?: string; id?: string };
      if (!res.ok) {
        setMsg({ type: 'err', text: data.error || 'Erro ao cadastrar bicicletário e acessos.' });
        return;
      }

      setMsg({ type: 'ok', text: `Bicicletário "${stationName.trim()}" e acessos cadastrados com sucesso!` });
      setStationName('');
      setAddress('');
      setManagerName('');
      setWhatsapp('');
      setEmail('');
      setPlan('Mensal');
      setMonthlyFee('99.90');
      setDueDay('10');
      setOpFullName('');
      setOpUsername('');
      setOpPassword('');
      setAdFullName('');
      setAdUsername('');
      setAdPassword('');
      setAdGoogleEmail('');
      if (data.id) setExpandedId(data.id);
      await onRefreshAll();
    } catch {
      setMsg({ type: 'err', text: 'Erro de conexão ao cadastrar novo acesso.' });
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (m: ManagerAccountRecord) => {
    setEditingManager(m);
    setEditForm({
      stationName: m.stationName,
      address: m.address,
      managerName: m.managerName,
      whatsapp: m.whatsapp,
      email: m.email,
      plan: m.plan,
      monthlyFee: m.monthlyFee.toFixed(2),
      dueDay: String(m.dueDay),
      nextDueDate: m.nextDueDate,
      opFullName: m.operatorUser?.fullName || '',
      opUsername: m.operatorUser?.username || '',
      opPassword: '',
      mgrFullName: m.managerUser?.fullName || '',
      mgrUsername: m.managerUser?.username || '',
      mgrPassword: '',
      mgrGoogleEmail: m.managerUser?.googleEmail || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingManager) return;
    setSavingEdit(true);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = {
        stationName: editForm.stationName.trim(),
        address: editForm.address.trim(),
        managerName: editForm.managerName.trim(),
        whatsapp: editForm.whatsapp.trim(),
        email: editForm.email.trim().toLowerCase(),
        plan: editForm.plan,
        monthlyFee: Number(editForm.monthlyFee) || 99.9,
        dueDay: Number(editForm.dueDay) || 10,
        nextDueDate: editForm.nextDueDate,
      };
      if (editForm.opUsername.trim()) {
        payload.operatorPatch = {
          fullName: editForm.opFullName.trim(),
          username: editForm.opUsername.trim().toLowerCase(),
          ...(editForm.opPassword.trim().length >= 6 ? { password: editForm.opPassword.trim() } : {}),
        };
      }
      if (editForm.mgrUsername.trim()) {
        payload.managerPatch = {
          fullName: editForm.mgrFullName.trim(),
          username: editForm.mgrUsername.trim().toLowerCase(),
          googleEmail: editForm.mgrGoogleEmail.trim().toLowerCase(),
          ...(editForm.mgrPassword.trim().length >= 6 ? { password: editForm.mgrPassword.trim() } : {}),
        };
      }

      const res = await fetch(`/api/owner/managers/${editingManager.id}`, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMsg({ type: 'err', text: data.error || 'Erro ao atualizar gestor.' });
        return;
      }
      setEditingManager(null);
      setMsg({ type: 'ok', text: `Dados de "${editForm.stationName}" atualizados com sucesso!` });
      await onRefreshAll();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleUserActive = async (userId: string, active: boolean) => {
    await fetch(`/api/admin/users/${userId}`, {
      method: 'PUT',
      headers,
      credentials: 'include',
      body: JSON.stringify({ active: !active }),
    });
    await onRefreshAll();
  };

  const handleDeleteManager = async (m: ManagerAccountRecord): Promise<boolean> => {
    try {
      const res = await fetch(`/api/owner/managers/${m.id}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      if (res.ok) {
        return true;
      }
      const d = (await res.json()) as { error?: string };
      setMsg({ type: 'err', text: d.error || 'Não foi possível excluir.' });
      return false;
    } catch {
      setMsg({ type: 'err', text: 'Erro de conexão ao excluir.' });
      return false;
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-abas */}
      <div className="flex flex-wrap gap-3 p-1.5 bg-slate-200/80 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('accesses')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            subTab === 'accesses' ? 'bg-white text-purple-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>🏢</span>
          <span>Criar e Gerenciar Acessos</span>
          <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-purple-100 text-purple-800 font-extrabold">
            {managers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('bikes')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            subTab === 'bikes' ? 'bg-white text-purple-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>🚲</span>
          <span>Bicicletas Guardadas</span>
          <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 font-extrabold">
            {guardadas.length}
          </span>
        </button>
      </div>

      {subTab === 'accesses' && (
        <div className="space-y-6">
          {/* Formulário completo de criação */}
          <div className="bg-white rounded-2xl shadow-md border border-slate-200 p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg">Cadastrar Novo Gestor, Bicicletário e Acessos</h3>
                <p className="text-slate-500 text-xs">
                  Configure os dados comerciais/cobrança e gere o acesso do Operador e do Painel do Gestor em uma única etapa.
                </p>
              </div>
            </div>

            {msg && (
              <div
                className={`mb-4 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between border ${
                  msg.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                <span>{msg.type === 'ok' ? '✅' : '⚠️'} {msg.text}</span>
                <button type="button" onClick={() => setMsg(null)} className="opacity-60 hover:opacity-100 ml-2 cursor-pointer">✕</button>
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-5">
              {/* Bloco 1: Dados do Bicicletário & Gestor */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-purple-700" />
                  Dados do Bicicletário, Gestor e Mensalidade
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nome do Bicicletário *</label>
                    <input
                      type="text"
                      required
                      value={stationName}
                      onChange={(e) => setStationName(e.target.value)}
                      placeholder="Ex: Bicicletário Centro"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Endereço Completo</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Ex: Rua das Flores, 123 – Centro"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nome do Gestor *</label>
                    <input
                      type="text"
                      required
                      value={managerName}
                      onChange={(e) => {
                        setManagerName(e.target.value);
                        if (!adFullName) setAdFullName(e.target.value);
                      }}
                      placeholder="Ex: Carlos Mendes"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">WhatsApp</label>
                    <input
                      type="text"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(formatPhoneBR(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">E-mail do Gestor</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="gestor@bicicletario.com"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Plano</label>
                    <select
                      value={plan}
                      onChange={(e) => setPlan(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-purple-500 outline-none"
                    >
                      <option value="Mensal">Mensal</option>
                      <option value="Mensal Pro">Mensal Pro</option>
                      <option value="Trimestral">Trimestral</option>
                      <option value="Anual">Anual</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Valor Mensalidade (R$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={monthlyFee}
                      onChange={(e) => setMonthlyFee(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Dia de Vencimento *</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      required
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Bloco Verde: Operador */}
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Monitor className="w-4 h-4" />
                    Acesso do Operador (Sistema) — Entrada e Saída de Bicicletas
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpPassword(generateStrongPassword(10));
                      setShowOpPass(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    Gerar Senha Forte
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nome Completo</label>
                    <input
                      type="text"
                      value={opFullName}
                      onChange={(e) => setOpFullName(e.target.value)}
                      placeholder="Ex: João Porteiro"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-600 uppercase">Login do Operador</label>
                      {opUsername && <CopyTextButton text={opUsername.trim().toLowerCase()} label="Login" />}
                    </div>
                    <input
                      type="text"
                      value={opUsername}
                      onChange={(e) => setOpUsername(e.target.value)}
                      placeholder="Ex: op_centro"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-600 uppercase">Senha do Operador</label>
                      {opPassword && <CopyTextButton text={opPassword} label="Senha" />}
                    </div>
                    <div className="relative">
                      <input
                        type={showOpPass ? 'text' : 'password'}
                        value={opPassword}
                        onChange={(e) => setOpPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full px-3.5 py-2.5 pr-10 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOpPass(!showOpPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showOpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {opPassword && <PasswordStrengthMeter password={opPassword} />}
                  </div>
                </div>
              </div>

              {/* Bloco Roxo: Painel Administrativo / Gestor */}
              <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black text-purple-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-4 h-4" />
                    Painel do Gestor / Administrativo — Gestão do Bicicletário
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdPassword(generateStrongPassword(12));
                      setShowAdPass(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    Gerar Senha Forte
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nome Completo</label>
                    <input
                      type="text"
                      value={adFullName}
                      onChange={(e) => setAdFullName(e.target.value)}
                      placeholder="Ex: Maria Gestora"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-600 uppercase">Login do Gestor</label>
                      {adUsername && <CopyTextButton text={adUsername.trim().toLowerCase()} label="Login" />}
                    </div>
                    <input
                      type="text"
                      value={adUsername}
                      onChange={(e) => setAdUsername(e.target.value)}
                      placeholder="Ex: gestor_centro"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-600 uppercase">Senha do Gestor</label>
                      {adPassword && <CopyTextButton text={adPassword} label="Senha" />}
                    </div>
                    <div className="relative">
                      <input
                        type={showAdPass ? 'text' : 'password'}
                        value={adPassword}
                        onChange={(e) => setAdPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full px-3.5 py-2.5 pr-10 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdPass(!showAdPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showAdPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {adPassword && <PasswordStrengthMeter password={adPassword} />}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Conta Google (2ª Etapa)</label>
                    <input
                      type="email"
                      value={adGoogleEmail}
                      onChange={(e) => setAdGoogleEmail(e.target.value)}
                      placeholder="exemplo@gmail.com"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-600 hover:to-indigo-600 text-white font-bold text-sm shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  {submitting ? 'Salvando...' : 'Cadastrar Novo Acesso'}
                </button>
              </div>
            </form>
          </div>

          {/* Lista expansível de Bicicletários / Gestores */}
          <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="font-extrabold text-slate-800 text-sm flex items-center gap-2">
                <Building2 className="w-4 h-4 text-purple-700" />
                Acessos Cadastrados no Sistema ({managers.length} bicicletário{managers.length !== 1 ? 's' : ''})
              </div>
              <button
                type="button"
                onClick={() => void onRefreshAll()}
                className="text-xs text-purple-700 hover:text-purple-900 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Atualizar Lista
              </button>
            </div>

            {managers.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-sm">
                Nenhum bicicletário cadastrado ainda. Utilize o formulário acima para cadastrar o primeiro gestor.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {managers.map((m) => {
                  const isOpen = expandedId === m.id;
                  return (
                    <div key={m.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : m.id)}
                        className="w-full text-left px-6 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-700 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                            <Bike className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-slate-900 text-base">{m.stationName}</span>
                              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getBillingStatusBadgeClass(m.status)}`}>
                                {m.status}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                              <span>Gestor: <strong className="text-slate-700">{m.managerName}</strong></span>
                              <span>· Plano {m.plan}: <strong>{formatCurrencyBRL(m.monthlyFee)}</strong></span>
                              <span>· Venc: <strong>{formatDateBR(m.nextDueDate)}</strong></span>
                              {m.operatorUser && <span className="text-emerald-700 font-semibold">🖥️ Operador</span>}
                              {m.managerUser && <span className="text-purple-700 font-semibold">🛡️ Painel Gestor</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs font-mono font-bold text-slate-500">
                            {m.parkedBikesCount} guardada(s)
                          </span>
                          <span className={`text-slate-400 text-lg transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
                            ▾
                          </span>
                        </div>
                      </button>

                      {isOpen && (
                        <div className="px-6 pb-6 pt-3 bg-slate-50/70 border-t border-slate-200 space-y-4">
                          {/* Dados de Pagamento e Contato do Gestor */}
                          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-black text-slate-700 uppercase tracking-wider">
                                💳 Assinatura, Contato & Cobrança
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(m)}
                                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onToggleBlock(m)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer ${
                                    m.isBlocked
                                      ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'
                                      : 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                                  }`}
                                >
                                  {m.isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                                  {m.isBlocked ? 'Ativar Acesso' : 'Pausar Acesso'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenHistoryModal(m)}
                                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5" />
                                  Ver Pagamentos
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenPayModal(m.id)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  Renovar Mensalidade
                                </button>
                                <AnimatedDeleteButton
                                  label="Excluir"
                                  size="sm"
                                  tone="soft"
                                  onConfirm={() => handleDeleteManager(m)}
                                  onSuccessAfterAnimation={async () => {
                                    setMsg({ type: 'ok', text: `Bicicletário "${m.stationName}" excluído.` });
                                    await onRefreshAll();
                                  }}
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Plano & Valor</span>
                                <span className="font-extrabold text-slate-800">{m.plan} · {formatCurrencyBRL(m.monthlyFee)}</span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Vencimento</span>
                                <span className="font-extrabold text-slate-800">{formatDateBR(m.nextDueDate)} (dia {m.dueDay})</span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">WhatsApp / E-mail</span>
                                <span className="font-semibold text-slate-700 truncate block">
                                  {m.whatsapp || 'Sem WhatsApp'} {m.email ? `· ${m.email}` : ''}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Endereço</span>
                                <span className="font-semibold text-slate-700 truncate block">{m.address || 'Não informado'}</span>
                              </div>
                            </div>
                          </div>

                          {/* Acessos Juntos: Operador + Gestor */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {/* Acesso Operador */}
                            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="text-xs font-black text-emerald-800 uppercase">🖥️ Acesso do Operador</span>
                                {m.operatorUser && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleUserActive(m.operatorUser!.id, m.operatorUser!.active)}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    {m.operatorUser.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                                    {m.operatorUser.active ? 'Pausar Login' : 'Ativar Login'}
                                  </button>
                                )}
                              </div>
                              {m.operatorUser ? (
                                <div className="space-y-1.5 text-xs">
                                  <div className="font-bold text-slate-900">{m.operatorUser.fullName}</div>
                                  <div className="flex items-center gap-2">
                                    <code className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800">
                                      @{m.operatorUser.username}
                                    </code>
                                    <CopyTextButton text={m.operatorUser.username} label="Login" />
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.operatorUser.active ? 'bg-emerald-200 text-emerald-900' : 'bg-slate-200 text-slate-600'}`}>
                                      {m.operatorUser.active ? 'Ativo' : 'Pausado'}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500">Nenhum operador vinculado (adicione em Editar).</p>
                              )}
                            </div>

                            {/* Acesso Painel do Gestor */}
                            <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200">
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="text-xs font-black text-purple-800 uppercase">🛡️ Painel do Gestor</span>
                                {m.managerUser && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleUserActive(m.managerUser!.id, m.managerUser!.active)}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-purple-300 text-purple-800 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    {m.managerUser.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                                    {m.managerUser.active ? 'Pausar Login' : 'Ativar Login'}
                                  </button>
                                )}
                              </div>
                              {m.managerUser ? (
                                <div className="space-y-1.5 text-xs">
                                  <div className="font-bold text-slate-900">{m.managerUser.fullName}</div>
                                  <div className="flex items-center gap-2">
                                    <code className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800">
                                      @{m.managerUser.username}
                                    </code>
                                    <CopyTextButton text={m.managerUser.username} label="Login" />
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.managerUser.active ? 'bg-emerald-200 text-emerald-900' : 'bg-slate-200 text-slate-600'}`}>
                                      {m.managerUser.active ? 'Ativo' : 'Pausado'}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500">Nenhum acesso de gestor vinculado (adicione em Editar).</p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-aba 2: Bicicletas dos Clientes atualmente guardadas */}
      {subTab === 'bikes' && (
        <div className="space-y-4">
          <h2 className="font-bold text-slate-700 text-lg flex items-center gap-2">
            <span>🚲</span> Bicicletas Atualmente Guardadas ({guardadas.length})
          </h2>
          <div className="grid gap-4">
            {guardadas.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center text-slate-400">
                <Bike className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                <p className="font-semibold">Nenhuma bicicleta guardada no momento.</p>
              </div>
            ) : (
              guardadas.map((b) => {
                const hours = getParkedHours(b.entryIso);
                const isLate = b.paymentStatus === 'Pendente' && hours >= (settings?.pendingAlertHours ?? 12);
                return (
                  <div
                    key={b.id}
                    className={`bg-white rounded-2xl shadow-sm border border-slate-200 p-5 border-l-4 ${
                      isLate ? 'border-l-rose-500' : b.paymentStatus === 'Pendente' ? 'border-l-amber-400' : 'border-l-emerald-500'
                    }`}
                  >
                    <div className="flex flex-wrap items-start gap-3 justify-between">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-mono font-bold text-blue-700">{b.serialNumber}</span>
                          {b.stationName && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200">
                              🏢 {b.stationName}
                            </span>
                          )}
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${isLate ? 'bg-rose-100 text-rose-700' : b.paymentStatus === 'Pendente' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                            {isLate ? 'VENCIDO' : b.paymentStatus}
                          </span>
                        </div>
                        <div className="text-slate-800 font-bold">{b.clientName}</div>
                        <div className="text-slate-500 text-xs">{b.clientPhone}</div>
                      </div>
                      <div className="text-right text-xs">
                        <div className="text-slate-600 font-semibold">{Math.floor(hours)}h {Math.round((hours % 1) * 60)}min guardada</div>
                        <div className="text-slate-900 font-black text-sm mt-0.5">{formatCurrencyBRL(b.feeCharged)}</div>
                        <div className="text-slate-400">desde {new Date(b.entryIso).toLocaleString('pt-BR')}</div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Modal Editar Bicicletário / Gestor / Vencimento / Credenciais */}
      {editingManager && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-6 py-4 bg-gradient-to-r from-purple-900 to-indigo-800 text-white flex items-center justify-between">
              <h3 className="font-black text-base">Editar Gestor e Bicicletário — {editingManager.stationName}</h3>
              <button type="button" onClick={() => setEditingManager(null)} className="p-1 rounded-lg hover:bg-white/15 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">Nome do Bicicletário</label>
                  <input type="text" required value={editForm.stationName} onChange={(e) => setEditForm({ ...editForm, stationName: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">Nome do Gestor</label>
                  <input type="text" required value={editForm.managerName} onChange={(e) => setEditForm({ ...editForm, managerName: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl" />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 uppercase block mb-1">Endereço</label>
                  <input type="text" value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">WhatsApp</label>
                  <input type="text" value={editForm.whatsapp} onChange={(e) => setEditForm({ ...editForm, whatsapp: formatPhoneBR(e.target.value) })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">E-mail</label>
                  <input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">Plano</label>
                  <input type="text" value={editForm.plan} onChange={(e) => setEditForm({ ...editForm, plan: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">Valor Mensalidade (R$)</label>
                  <input type="number" step="0.01" value={editForm.monthlyFee} onChange={(e) => setEditForm({ ...editForm, monthlyFee: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold" />
                </div>
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">Dia de Vencimento</label>
                  <input type="number" min="1" max="31" value={editForm.dueDay} onChange={(e) => setEditForm({ ...editForm, dueDay: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="font-bold text-slate-600 uppercase block mb-1">Data Próximo Vencimento</label>
                  <input type="date" value={editForm.nextDueDate} onChange={(e) => setEditForm({ ...editForm, nextDueDate: e.target.value })} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold" />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="font-black text-emerald-800 uppercase">🖥️ Credenciais do Operador</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input type="text" placeholder="Nome Operador" value={editForm.opFullName} onChange={(e) => setEditForm({ ...editForm, opFullName: e.target.value })} className="px-3 py-2 bg-white border border-slate-300 rounded-xl" />
                  <input type="text" placeholder="Login Operador" value={editForm.opUsername} onChange={(e) => setEditForm({ ...editForm, opUsername: e.target.value })} className="px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono" />
                  <input type="text" placeholder="Nova senha (vazio = manter)" value={editForm.opPassword} onChange={(e) => setEditForm({ ...editForm, opPassword: e.target.value })} className="px-3 py-2 bg-white border border-slate-300 rounded-xl" />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 space-y-2">
                <div className="font-black text-purple-800 uppercase">🛡️ Credenciais do Painel do Gestor</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input type="text" placeholder="Nome Gestor" value={editForm.mgrFullName} onChange={(e) => setEditForm({ ...editForm, mgrFullName: e.target.value })} className="px-3 py-2 bg-white border border-slate-300 rounded-xl" />
                  <input type="text" placeholder="Login Gestor" value={editForm.mgrUsername} onChange={(e) => setEditForm({ ...editForm, mgrUsername: e.target.value })} className="px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono" />
                  <input type="text" placeholder="Nova senha (vazio = manter)" value={editForm.mgrPassword} onChange={(e) => setEditForm({ ...editForm, mgrPassword: e.target.value })} className="px-3 py-2 bg-white border border-slate-300 rounded-xl" />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingManager(null)} className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={savingEdit} className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {savingEdit ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
