import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export const SECRET_LAB_PATH = '/_lab/patata';
const SECRET_KEYWORD = 'patata';
const STORAGE_KEY = 'fermium_secret_lab_unlocked';

export function isSecretKeyword(value: string): boolean {
  return value.trim().toLowerCase() === SECRET_KEYWORD;
}

export function unlockSecretLab(): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Ignora errori storage in ambienti ristretti
  }
}

export function lockSecretLab(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignora errori storage in ambienti ristretti
  }
}

export function isSecretLabUnlocked(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Isolated hotkey listener (`Ctrl + Shift + K`) mounted at Router root.
 * Pressing the combo opens/unlocks the secret rank optimizer, or locks & exits when inside it.
 */
export const SecretHotkeyListener: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (pathname === SECRET_LAB_PATH) {
          lockSecretLab();
          navigate('/');
        } else {
          unlockSecretLab();
          navigate(SECRET_LAB_PATH);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, pathname]);

  return null;
};
