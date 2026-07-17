import { get, set } from 'idb-keyval';

export interface HighScore {
  duels: number;
  date: string;
}

const KEY = 'duelo-highscores';

export async function getHighScores(): Promise<HighScore[]> {
  try {
    const scores = await get<HighScore[]>(KEY);
    return scores || [];
  } catch {
    return [];
  }
}

export async function saveHighScore(duels: number): Promise<HighScore[]> {
  try {
    const scores = await getHighScores();
    scores.push({ duels, date: new Date().toLocaleDateString('es-ES') });
    scores.sort((a, b) => b.duels - a.duels);
    const top = scores.slice(0, 10);
    await set(KEY, top);
    return top;
  } catch {
    return [{ duels, date: new Date().toLocaleDateString('es-ES') }];
  }
}
