import { useCallback, useState } from "react";
import { TRUE_GOD_STORAGE_KEY } from "../constants/board";

export function useTrueGodUnlock() {
  const [trueGodUnlocked, setTrueGodUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TRUE_GOD_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  const unlockTrueGod = useCallback(() => {
    setTrueGodUnlocked(true);
    try {
      localStorage.setItem(TRUE_GOD_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  return { trueGodUnlocked, unlockTrueGod };
}
