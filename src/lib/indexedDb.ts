import type { BikeRecord, PricingSettings } from '../types';

const DB_NAME = 'pedalpoint-offline-db';
const DB_VERSION = 1;

export interface OfflineEntryPayload {
  localId: string;
  clientName: string;
  clientPhone: string;
  bikeModel: string;
  bikeColor: string;
  notes: string;
  photoData: string | null;
  paymentStatus: 'Pago' | 'Pendente';
  entryIso: string;
  feeCharged: number;
}

export interface OfflineCheckoutPayload {
  idOrSerial: string;
  markPaid: boolean;
  timestamp: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('bikes')) {
        db.createObjectStore('bikes', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('outboxEntries')) {
        db.createObjectStore('outboxEntries', { keyPath: 'localId' });
      }
      if (!db.objectStoreNames.contains('outboxCheckouts')) {
        db.createObjectStore('outboxCheckouts', { keyPath: 'idOrSerial' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheBikes(bikes: BikeRecord[]): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction('bikes', 'readwrite');
    const store = tx.objectStore('bikes');
    store.clear();
    for (const b of bikes) {
      store.put(b);
    }
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB cacheBikes falhou:', err);
  }
}

export async function getCachedBikes(): Promise<BikeRecord[]> {
  try {
    const db = await openDB();
    const tx = db.transaction('bikes', 'readonly');
    const store = tx.objectStore('bikes');
    const req = store.getAll();
    const rows = await new Promise<BikeRecord[]>((res, rej) => {
      req.onsuccess = () => res((req.result as BikeRecord[]) || []);
      req.onerror = () => rej(req.error);
    });
    return rows.sort((a, b) => b.entryIso.localeCompare(a.entryIso));
  } catch {
    return [];
  }
}

export async function cacheSettings(settings: PricingSettings): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key: 'settings', value: settings });
  } catch {
    // ignore
  }
}

export async function getCachedSettings(): Promise<PricingSettings | null> {
  try {
    const db = await openDB();
    const tx = db.transaction('meta', 'readonly');
    const req = tx.objectStore('meta').get('settings');
    const row = await new Promise<{ key: string; value: PricingSettings } | undefined>((res, rej) => {
      req.onsuccess = () => res(req.result as { key: string; value: PricingSettings } | undefined);
      req.onerror = () => rej(req.error);
    });
    return row?.value ?? null;
  } catch {
    return null;
  }
}

export async function queueOfflineEntry(entry: OfflineEntryPayload, optimisticRecord: BikeRecord): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(['outboxEntries', 'bikes'], 'readwrite');
  tx.objectStore('outboxEntries').put(entry);
  tx.objectStore('bikes').put(optimisticRecord);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function queueOfflineCheckout(payload: OfflineCheckoutPayload, updatedRecord: BikeRecord): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(['outboxCheckouts', 'bikes'], 'readwrite');
  tx.objectStore('outboxCheckouts').put(payload);
  tx.objectStore('bikes').put(updatedRecord);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function getOutboxCounts(): Promise<{ entries: OfflineEntryPayload[]; checkouts: OfflineCheckoutPayload[] }> {
  try {
    const db = await openDB();
    const tx = db.transaction(['outboxEntries', 'outboxCheckouts'], 'readonly');
    const req1 = tx.objectStore('outboxEntries').getAll();
    const req2 = tx.objectStore('outboxCheckouts').getAll();
    const [entries, checkouts] = await Promise.all([
      new Promise<OfflineEntryPayload[]>((res, rej) => {
        req1.onsuccess = () => res((req1.result as OfflineEntryPayload[]) || []);
        req1.onerror = () => rej(req1.error);
      }),
      new Promise<OfflineCheckoutPayload[]>((res, rej) => {
        req2.onsuccess = () => res((req2.result as OfflineCheckoutPayload[]) || []);
        req2.onerror = () => rej(req2.error);
      }),
    ]);
    return { entries, checkouts };
  } catch {
    return { entries: [], checkouts: [] };
  }
}

export async function clearOutbox(): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(['outboxEntries', 'outboxCheckouts'], 'readwrite');
    tx.objectStore('outboxEntries').clear();
    tx.objectStore('outboxCheckouts').clear();
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // ignore
  }
}

/**
 * Limpa todos os dados privados armazenados no IndexedDB do navegador.
 * Deve ser chamada no logout do Operador e do Gestor para proteger dados de clientes.
 * Dados de configuração (settings) são preservados pois não são sensíveis.
 */
export async function clearPrivateData(): Promise<void> {
  try {
    const db = await openDB();
    // Limpa bikes (dados de clientes, fotos) e fila offline
    const stores: string[] = ['bikes', 'outboxEntries', 'outboxCheckouts'];
    for (const storeName of stores) {
      if (db.objectStoreNames.contains(storeName)) {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
        await new Promise<void>((res, rej) => {
          tx.oncomplete = () => res();
          tx.onerror = () => rej(tx.error);
        });
      }
    }
    // Remove o cache de bicicletas do meta store (timestamp de sync)
    if (db.objectStoreNames.contains('meta')) {
      const txMeta = db.transaction('meta', 'readwrite');
      txMeta.objectStore('meta').delete('bikes');
    }
  } catch (err) {
    console.warn('[PedalPoint] clearPrivateData: falha ao limpar IndexedDB:', err);
  }
}
