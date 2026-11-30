// Local save / resume. A run is fully described by its seed plus a compact
// record of what the player has done, because decks regenerate identically.

const KEY = 'echo-protocol/save/v1';

export const SaveGame = {
  exists() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } },
  load() { try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } },
  store(data) { try { localStorage.setItem(KEY, JSON.stringify({ ...data, savedAt: Date.now(), version: 1 })); return true; } catch (e) { return false; } },
  clear() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },
};
