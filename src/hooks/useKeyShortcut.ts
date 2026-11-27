import { useEffect, useRef } from 'react';

/**
 * Registra um atalho global de tecla única (ex.: F2, F3) enquanto habilitado.
 */
export function useKeyShortcut(
  targetKey: string,
  handler: () => void,
  disabled = false,
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key.toUpperCase() === targetKey.toUpperCase() || e.code === targetKey) {
        e.preventDefault();
        handlerRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [targetKey, disabled]);
}
