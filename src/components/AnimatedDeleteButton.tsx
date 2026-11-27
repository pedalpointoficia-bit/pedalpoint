import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';

type DeletePhase =
  | 'idle'
  | 'armed'
  | 'swallowing'
  | 'circling'
  | 'done';

interface CharVector {
  dx: number;
  dy: number;
  peakY: number;
  rot: number;
  delayMs: number;
  flyDurMs: number;
}

export interface AnimatedDeleteButtonProps {
  /**
   * Executada ao confirmar a exclusão.
   * Retorne `false` caso a exclusão falhe no servidor e a animação deva abortar sem mostrar "Excluído!".
   * IMPORTANTE: Evite chamar `onRefresh()` dentro de `onConfirm` se `onRefresh` desmontar este botão;
   * passe a atualização da lista em `onSuccessAfterAnimation` para que o ciclo completo toque até o fim!
   */
  onConfirm: () => Promise<boolean | void> | boolean | void;
  /** Chamado após a conclusão visual da animação ("✓ Excluído!"). Ideal para atualizar listas (`onRefresh`). */
  onSuccessAfterAnimation?: () => Promise<void> | void;
  /** Rótulo do botão (ex: "Excluir", "Excluir Todos (14)"). Vazio para modo compacto (só ícone). */
  label?: string;
  /** Tamanho do botão pílula */
  size?: 'xs' | 'sm' | 'md';
  /** 'solid' = rosa/vermelho sólido com texto branco (igual botão Excluir Todos). 'soft' = fundo suave rose-100. */
  tone?: 'solid' | 'soft';
  /** Exige 2º clique no mesmo botão antes de apagar (padrão true por segurança). */
  requireConfirm?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
}

/**
 * Botão de exclusão altamente animado:
 * 1) Hover: tampa da lixeira entreabre suavemente.
 * 2) 1º clique (se requireConfirm=true): tampa abre pronta + pílula pulsa e exibe aviso compacto ao lado (sem quebrar o botão).
 * 3) Ao excluir: botão escurece, tampa abre totalmente, TODAS as letras saltam em arco parabólico para dentro da lixeira,
 *    tampa fecha com bounce, pílula encolhe para um círculo com anel de progresso giratório,
 *    emite onda elástica e expande em verde com Check ✓ ("Excluído!").
 */
export const AnimatedDeleteButton: React.FC<AnimatedDeleteButtonProps> = ({
  onConfirm,
  onSuccessAfterAnimation,
  label = '',
  size = 'sm',
  tone = 'solid',
  requireConfirm = true,
  disabled = false,
  title = 'Excluir',
  className = '',
}) => {
  const [phase, setPhase] = useState<DeletePhase>('idle');
  const [hovered, setHovered] = useState(false);
  const [errorShake, setErrorShake] = useState(false);
  const [pillWidth, setPillWidth] = useState<number | null>(null);
  const [charVectors, setCharVectors] = useState<CharVector[]>([]);

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const trashRef = useRef<SVGSVGElement | null>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const mountedRef = useRef(true);
  const armedTimerRef = useRef<number | null>(null);
  const animTimersRef = useRef<number[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (armedTimerRef.current) window.clearTimeout(armedTimerRef.current);
      animTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Auto-cancela confirmação armada após 4.5s sem ação
  useEffect(() => {
    if (armedTimerRef.current) {
      window.clearTimeout(armedTimerRef.current);
      armedTimerRef.current = null;
    }
    if (phase === 'armed') {
      armedTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setPhase('idle');
      }, 4500);
    }
  }, [phase]);

  const chars = useMemo(() => (label ? Array.from(label) : []), [label]);

  const dims = useMemo(() => {
    if (size === 'xs') {
      return {
        circle: 30,
        heightClass: 'h-[30px]',
        padClass: label ? 'px-3' : 'w-[30px] px-0',
        textClass: 'text-[11px]',
        iconClass: 'w-3.5 h-3.5',
        doneWidth: label ? 98 : 30,
        ringR: 13.5,
      };
    }
    if (size === 'md') {
      return {
        circle: 40,
        heightClass: 'h-[40px]',
        padClass: label ? 'px-5' : 'w-[40px] px-0',
        textClass: 'text-xs sm:text-sm',
        iconClass: 'w-4 h-4',
        doneWidth: label ? 124 : 40,
        ringR: 18.5,
      };
    }
    return {
      circle: 34,
      heightClass: 'h-[34px]',
      padClass: label ? 'px-3.5' : 'w-[34px] px-0',
      textClass: 'text-xs',
      iconClass: 'w-3.5 h-3.5',
      doneWidth: label ? 108 : 34,
      ringR: 15.5,
    };
  }, [size, label]);

  const ringCircumference = useMemo(() => Number((2 * Math.PI * dims.ringR).toFixed(2)), [dims.ringR]);

  const clearAnimTimers = () => {
    animTimersRef.current.forEach((id) => window.clearTimeout(id));
    animTimersRef.current = [];
  };

  const runDeleteAnimation = async () => {
    clearAnimTimers();

    // 1) Medir posição real do botão, da lixeira e de cada letra para calcular trajetória parabólica exata
    const btnEl = btnRef.current;
    const trashEl = trashRef.current;
    const currentWidth = btnEl ? Math.ceil(btnEl.getBoundingClientRect().width) : null;
    setPillWidth(currentWidth);

    let vectors: CharVector[] = [];
    let swallowMs = 620;

    if (chars.length > 0 && trashEl) {
      const trashRect = trashEl.getBoundingClientRect();
      const mouthX = trashRect.left + trashRect.width * 0.52;
      const mouthY = trashRect.top + trashRect.height * 0.45;
      const stagger = Math.max(15, Math.min(34, Math.floor(270 / Math.max(1, chars.length))));
      const flyDur = 400;

      vectors = chars.map((_, idx) => {
        const span = charRefs.current[idx];
        if (!span) {
          return { dx: -40, dy: 0, peakY: -20, rot: -170, delayMs: idx * stagger, flyDurMs: flyDur };
        }
        const r = span.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = Number((mouthX - cx).toFixed(1));
        const dy = Number((mouthY - cy).toFixed(1));
        const peakY = -Math.min(30, Math.max(18, Math.round(Math.abs(dx) * 0.16 + 15 + (idx % 3) * 2)));
        const rot = -155 - ((idx * 37) % 85);
        return { dx, dy, peakY, rot, delayMs: idx * stagger, flyDurMs: flyDur };
      });

      swallowMs = Math.max(580, (chars.length - 1) * stagger + flyDur + 55);
    } else {
      // Modo ícone compacto (mini papéis caem na lixeira)
      swallowMs = 560;
    }

    setCharVectors(vectors);
    setPhase('swallowing');

    // Dispara a operação real em paralelo (mas garante tempo mínimo da coreografia)
    const apiPromise = Promise.resolve()
      .then(() => onConfirm())
      .then((res) => (res === false ? { ok: false as const } : { ok: true as const }))
      .catch(() => ({ ok: false as const }));

    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, ms);
        animTimersRef.current.push(id);
      });

    // Fase 1: Tampa abre & letras mergulham na lixeira
    await waitMs(swallowMs);
    if (!mountedRef.current) return;

    // Fase 2: Tampa bate fechando + botão colapsa para círculo + anel gira
    setPhase('circling');
    const minCircleMs = 720;
    const [apiResult] = await Promise.all([apiPromise, waitMs(minCircleMs)]);
    if (!mountedRef.current) return;

    if (!apiResult.ok) {
      setPhase('idle');
      setPillWidth(null);
      setCharVectors([]);
      setErrorShake(true);
      const errId = window.setTimeout(() => {
        if (mountedRef.current) setErrorShake(false);
      }, 500);
      animTimersRef.current.push(errId);
      return;
    }

    // Fase 3: Pulso elástico + ✓ Excluído!
    setPhase('done');
    await waitMs(650);
    if (!mountedRef.current) return;

    if (onSuccessAfterAnimation) {
      await onSuccessAfterAnimation();
    }
    if (!mountedRef.current) return;

    // Se o componente ainda estiver montado na tela, volta suavemente ao estado inicial
    setPhase('idle');
    setPillWidth(null);
    setCharVectors([]);
  };

  const handleMainClick = () => {
    if (disabled) return;
    if (phase === 'swallowing' || phase === 'circling' || phase === 'done') return;

    if (requireConfirm && phase === 'idle') {
      setPhase('armed');
      return;
    }

    void runDeleteAnimation();
  };

  const isAnimating = phase === 'swallowing' || phase === 'circling' || phase === 'done';
  const isCircling = phase === 'circling';
  const isSwallowing = phase === 'swallowing';
  const isDone = phase === 'done';
  const isArmed = phase === 'armed';

  // Ângulo da tampa e inclinação do balde da lixeira
  const lidTransform = isSwallowing
    ? 'translate(-1.5px, -2.5px) rotate(-56deg)'
    : isArmed
      ? 'translate(-0.8px, -1.2px) rotate(-30deg)'
      : hovered && phase === 'idle'
        ? 'translate(-0.3px, -0.5px) rotate(-14deg)'
        : 'translate(0px, 0px) rotate(0deg)';

  const bucketTransform = isSwallowing ? 'rotate(8deg)' : 'rotate(0deg)';

  // Cores por estado (mantendo pílula rosa-vermelha fiel à foto quando idle, escurecendo como no vídeo ao engolir!)
  const bgClass = isDone
    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
    : isSwallowing || isCircling
      ? 'bg-[#1c212b] text-white shadow-lg shadow-slate-950/30'
      : isArmed
        ? 'bg-rose-700 text-white shadow-md shadow-rose-700/35 ring-4 ring-rose-500/25'
        : tone === 'solid'
          ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/25'
          : 'bg-rose-100 hover:bg-rose-200 text-rose-700';

  const inlineWidthStyle: React.CSSProperties | undefined = (() => {
    if (isSwallowing && pillWidth) {
      return { width: `${pillWidth}px` };
    }
    if (isCircling) {
      return { width: `${dims.circle}px`, paddingLeft: 0, paddingRight: 0 };
    }
    if (isDone) {
      return { width: `${dims.doneWidth}px` };
    }
    return undefined;
  })();

  return (
    <div className={`inline-flex items-center gap-1.5 relative ${className}`}>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        title={isArmed ? 'Clique novamente para confirmar a exclusão' : title}
        onClick={handleMainClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          ...inlineWidthStyle,
          transition:
            'width 360ms cubic-bezier(0.34, 1.35, 0.64, 1), background-color 260ms ease, color 200ms ease, transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 220ms ease',
        }}
        className={`relative inline-flex items-center justify-center rounded-full font-bold whitespace-nowrap select-none cursor-pointer overflow-visible active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed ${dims.heightClass} ${
          isCircling ? '' : dims.padClass
        } ${dims.textClass} ${bgClass} ${isArmed ? 'pedal-trash-armed-shake' : ''} ${
          errorShake ? 'pedal-trash-armed-shake' : ''
        }`}
      >
        {/* Anel circular de progresso ao redor da borda quando colapsado em círculo */}
        {isCircling && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none pedal-trash-ring-svg"
            viewBox={`0 0 ${dims.circle} ${dims.circle}`}
          >
            <circle
              cx={dims.circle / 2}
              cy={dims.circle / 2}
              r={dims.ringR}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="2.5"
            />
            <circle
              cx={dims.circle / 2}
              cy={dims.circle / 2}
              r={dims.ringR}
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              className="pedal-trash-ring-circle"
              style={{ '--ring-c': ringCircumference } as React.CSSProperties}
            />
          </svg>
        )}

        {/* Onda/ripple branca ao concluir o círculo (frame 00:03 do vídeo) */}
        {isDone && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-white/80 pointer-events-none pedal-trash-ripple"
          />
        )}

        {/* Estado Concluído: Checkmark animado ✓ + Excluído! */}
        {isDone ? (
          <span className="inline-flex items-center gap-1.5 text-white font-extrabold overflow-hidden">
            <svg className={`${dims.iconClass} shrink-0`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <path
                d="M5 13l4 4L19 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pedal-trash-check-path"
              />
            </svg>
            {label && <span className="pedal-trash-done-text">Excluído!</span>}
          </span>
        ) : (
          <span className="inline-flex items-center justify-center relative">
            {/* Mini folhinhas voando quando estiver no modo só-ícone (sem texto) */}
            {isSwallowing && chars.length === 0 && (
              <span aria-hidden="true" className="absolute inset-0 pointer-events-none">
                <span
                  className="absolute left-2 top-0.5 w-1.5 h-2 rounded-[1px] bg-white pedal-trash-paper"
                  style={{ '--px': '12px', '--p-delay': '0ms' } as React.CSSProperties}
                />
                <span
                  className="absolute left-2.5 top-1 w-1.5 h-1.5 rounded-[1px] bg-rose-200 pedal-trash-paper"
                  style={{ '--px': '16px', '--p-delay': '90ms' } as React.CSSProperties}
                />
                <span
                  className="absolute left-1.5 top-0 w-1 h-1.5 rounded-[1px] bg-white pedal-trash-paper"
                  style={{ '--px': '9px', '--p-delay': '170ms' } as React.CSSProperties}
                />
              </span>
            )}

            {/* Lixeira SVG Articulada (Tampa + Corpo) */}
            <span className={`inline-flex items-center justify-center shrink-0 ${isCircling ? 'pedal-trash-gulp' : ''}`}>
              <svg
                ref={trashRef}
                className={`${dims.iconClass} overflow-visible`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {/* Tampa articulada com pivô na borda esquerda */}
                <g
                  style={{
                    transformBox: 'view-box',
                    transformOrigin: '4px 6px',
                    transform: lidTransform,
                    transition: 'transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                >
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                  <path d="M4 6h16" />
                </g>

                {/* Balde com 2 traços internos */}
                <g
                  style={{
                    transformBox: 'view-box',
                    transformOrigin: '12px 19px',
                    transform: bucketTransform,
                    transition: 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                >
                  <path d="M6.5 8l1 11.5a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8L17.5 8" />
                  <path d="M10.2 11.5v5.5" />
                  <path d="M13.8 11.5v5.5" />
                </g>
              </svg>
            </span>

            {/* Texto letra por letra (desaparece depois de ser engolido) */}
            {chars.length > 0 && !isCircling && (
              <span className="ml-1.5 inline-flex items-center overflow-visible">
                {chars.map((ch, idx) => {
                  const vec = charVectors[idx];
                  const flyStyle =
                    isSwallowing && vec
                      ? ({
                          '--dx': `${vec.dx}px`,
                          '--dy': `${vec.dy}px`,
                          '--peak-y': `${vec.peakY}px`,
                          '--rot': `${vec.rot}deg`,
                          '--fly-delay': `${vec.delayMs}ms`,
                          '--fly-dur': `${vec.flyDurMs}ms`,
                        } as React.CSSProperties)
                      : undefined;
                  return (
                    <span
                      key={idx}
                      ref={(el) => {
                        charRefs.current[idx] = el;
                      }}
                      style={flyStyle}
                      className={isSwallowing ? 'pedal-trash-letter' : 'inline-block'}
                    >
                      {ch === ' ' ? '\u00A0' : ch}
                    </span>
                  );
                })}
              </span>
            )}
          </span>
        )}
      </button>

      {/* Indicador compacto de confirmação (aparece apenas ao armar no 1º clique, mantendo a pílula principal intacta) */}
      {isArmed && !isAnimating && (
        <div className="inline-flex items-center gap-1 pedal-trash-confirm-slide">
          <button
            type="button"
            onClick={handleMainClick}
            className="px-2.5 py-1 rounded-full bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-[11px] font-extrabold whitespace-nowrap cursor-pointer shadow-xs transition-colors"
            title="Clique para excluir agora"
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={() => setPhase('idle')}
            className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
            title="Cancelar"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};

// Compatibilidade com código legado que importa DeleteButton
export const DeleteButton = AnimatedDeleteButton;
