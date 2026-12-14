// ============================================================================
// SONIDO DE NOTIFICACIONES
// ----------------------------------------------------------------------------
// Se genera con la Web Audio API para no depender de un archivo MP3. Son dos
// notas cortas y suaves (tipo campanita), no una alarma.
//
// Los navegadores bloquean el audio hasta que la persona interactúa con la
// página. Por eso `unlockNotificationAudio` se llama en el primer clic o tecla.
// ============================================================================

let audioContext = null;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioContext) audioContext = new AudioCtx();
  return audioContext;
}

export function unlockNotificationAudio() {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === "suspended") {
    context.resume().catch(() => {});
  }
}

export function playNotificationSound() {
  const context = getAudioContext();
  if (!context) return;

  const play = () => {
    const now = context.currentTime;
    const notes = [
      { frequency: 880, start: 0, duration: 0.16 },
      { frequency: 1174.66, start: 0.12, duration: 0.22 },
      // Tercera nota: le da cuerpo y hace que se escuche más sin sonar a alarma.
      { frequency: 1318.51, start: 0.24, duration: 0.24 },
    ];

    for (const note of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = now + note.start;
      const end = start + note.duration;

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(note.frequency, start);

      // Ataque y caída suaves para que no suene a pitido brusco.
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.3, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(end + 0.02);
    }
  };

  if (context.state === "suspended") {
    context
      .resume()
      .then(play)
      .catch(() => {});
  } else {
    play();
  }
}
