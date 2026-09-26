/**
 * Звук уведомления — без аудиофайлов, чистый WebAudio (два тона).
 *
 * Best-effort по определению: автоплей-политики браузеров глушат звук
 * без жеста юзера (особенно мобайл) — тогда просто тихо, попап всё равно
 * показывается. Вызывать только по факту нового уведомления, не в цикле.
 */
"use client";

let ctx: AudioContext | null = null;

/** Короткий «динь-динь» (880 → 660 Гц, по 0.12с). Молча терпит всё. */
export function playNotifySound(): void {
  try {
    if (typeof window === "undefined") return;
    const AC = window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    const doPlay = () => {
      if (!ctx) return;
      const now = ctx.currentTime;
      [880, 660].forEach((freq, i) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = now + i * 0.14;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.13);
      });
    };
    if (ctx.state === "suspended") {
      void ctx.resume().then(doPlay).catch(doPlay);
    } else {
      doPlay();
    }
  } catch {
    /* без звука — не повод шуметь в консоль */
  }
}
