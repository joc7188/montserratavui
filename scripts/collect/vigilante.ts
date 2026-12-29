import { fetchWithTimeout } from './types';

export interface VigilanteAlert {
  severity: 'info' | 'warning' | 'critical';
  code: string;
  message: string;
}

export async function notifyTelegram(alerts: VigilanteAlert[]): Promise<void> {
  const actionable = alerts.filter((a) => a.severity === 'warning' || a.severity === 'critical');
  if (actionable.length === 0) return;

  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();

  const lines = actionable.map((a) => {
    const icon = a.severity === 'critical' ? '🚨' : '⚠️';
    return `${icon} [${a.code}] ${a.message}`;
  });
  const text = `montserratavui.cat — Vigilante\n\n${lines.join('\n')}`;

  if (!token || !chatId) {
    console.log('[Vigilante] Telegram secrets not configured; alerts logged only:\n' + text);
    return;
  }

  try {
    const res = await fetchWithTimeout(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    if (!res.ok) {
      console.error(`[Vigilante] Telegram HTTP ${res.status}`);
    }
  } catch (err) {
    console.error('[Vigilante] Telegram send failed:', err);
  }
}
