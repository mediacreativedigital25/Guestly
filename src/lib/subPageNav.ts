import { useEffect, useRef, useState } from 'react';

export interface SubPageNavEntry {
  id: string;
  label: string;
  onBack: () => void;
}

let entries: SubPageNavEntry[] = [];
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function registerSubPageNav(entry: SubPageNavEntry): () => void {
  entries = [...entries.filter((e) => e.id !== entry.id), entry];
  notify();
  return () => {
    entries = entries.filter((e) => e.id !== entry.id);
    notify();
  };
}

export function useSubPageNavEntries(): SubPageNavEntry[] {
  const [snapshot, setSnapshot] = useState<SubPageNavEntry[]>(entries);

  useEffect(() => {
    const update = () => setSnapshot([...entries]);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);

  return snapshot;
}

export function useRegisterSubPageNav(
  active: boolean,
  id: string,
  label: string,
  onBack: () => void
) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return registerSubPageNav({
      id,
      label,
      onBack: () => onBackRef.current(),
    });
  }, [active, id, label]);
}
