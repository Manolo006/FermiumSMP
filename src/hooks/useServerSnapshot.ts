import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { getFirebaseServices } from '../config/firebase';
import { SERVER_STATUS_STALE_MS } from './useServerStatus';

export interface ServerSnapshot {
  online: boolean;
  playersOnline: number;
  maxPlayers: number;
  tps: number;
}

/**
 * One-shot read of the live status for the home page. The status page keeps its realtime
 * listener; using it here would bill a Firestore read per update for every home visitor.
 * `undefined` while loading, `null` when the status is not available.
 */
export function useServerSnapshot(): ServerSnapshot | null | undefined {
  const [snapshot, setSnapshot] = useState<ServerSnapshot | null | undefined>(undefined);

  useEffect(() => {
    const services = getFirebaseServices();
    if (!services) {
      setSnapshot(null);
      return;
    }
    let cancelled = false;
    getDoc(doc(services.db, 'server_status', 'live'))
      .then((snap) => {
        if (cancelled) return;
        const raw = snap.data();
        if (!raw || typeof raw.updatedAtMs !== 'number') {
          setSnapshot(null);
          return;
        }
        const fresh = Date.now() - raw.updatedAtMs <= SERVER_STATUS_STALE_MS;
        setSnapshot({
          online: Boolean(raw.online) && fresh,
          playersOnline: Number(raw.playersOnline) || 0,
          maxPlayers: Number(raw.maxPlayers) || 0,
          tps: Number(raw.tps) || 0,
        });
      })
      .catch(() => {
        if (!cancelled) setSnapshot(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return snapshot;
}
