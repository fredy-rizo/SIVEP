import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Volume2, VolumeX } from 'lucide-react';
import api from '../utils/api';
import {
  playNotificationSound,
  unlockNotificationAudio,
} from '../utils/notificationSound';

function relativeTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Hace ${days} d`;
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
}

export function NotificationsBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef(null);
  const lastUnreadRef = useRef(null);
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return localStorage.getItem('sivep-notification-sound') !== 'off';
    } catch {
      return true;
    }
  });
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  // Los navegadores no permiten audio hasta que la persona interactúa. Se
  // desbloquea con el primer clic o tecla y luego queda listo para el aviso.
  useEffect(() => {
    const unlock = () => unlockNotificationAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const loadUnread = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications/unread-count');
      const next = Number(data.unread) || 0;
      const previous = lastUnreadRef.current;

      // Solo suena si el contador SUBE. La primera lectura solo fija la base.
      if (previous !== null && next > previous && soundOnRef.current) {
        playNotificationSound();
      }

      lastUnreadRef.current = next;
      setUnread(next);
    } catch {
      // Sin sesión o sin conexión: la campana simplemente no muestra badge.
    }
  }, []);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/notifications', { params: { limit: 20 } });
      setItems(data.notifications || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUnread();
    const timer = setInterval(loadUnread, 25000);
    const onFocus = () => loadUnread();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadUnread]);

  useEffect(() => {
    if (!open) return;

    loadList();
    const onPointerDown = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open, loadList]);

  const openNotification = async (item) => {
    setOpen(false);

    if (!item.read_at) {
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row,
        ),
      );
      setUnread((current) => Math.max(0, current - 1));
      try {
        await api.patch(`/notifications/${item.id}/read`, {});
      } catch {
        // Si falla, el contador se corrige en la siguiente consulta.
      }
    }

    if (item.link) navigate(item.link);
  };

  const markAllRead = async () => {
    if (unread === 0) return;
    setUnread(0);
    setItems((prev) =>
      prev.map((row) => ({
        ...row,
        read_at: row.read_at || new Date().toISOString(),
      })),
    );
    try {
      await api.post('/notifications/read-all', {});
    } catch {
      loadUnread();
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundOnRef.current = next;
    try {
      localStorage.setItem('sivep-notification-sound', next ? 'on' : 'off');
    } catch {
      // Si el navegador bloquea localStorage, el sonido funciona en esta sesión.
    }

    // Al activarlo se reproduce una muestra para confirmar que sí suena.
    if (next) {
      unlockNotificationAudio();
      playNotificationSound();
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative p-2 rounded-lg hover:bg-gray-100 text-unal-secondary transition-colors"
        aria-label={
          unread > 0 ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'
        }
        title="Notificaciones"
      >
        <Bell className="w-5 h-5" strokeWidth={2.5} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-unal-primary px-1 text-[11px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl z-50">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-unal-secondary">
                Notificaciones
              </p>
              <p className="text-xs text-unal-secondary-light">
                {unread > 0 ? `${unread} sin leer` : 'Todo al día'}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleSound}
                className="rounded-lg p-1.5 text-unal-secondary transition-colors hover:bg-gray-100"
                aria-label={soundOn ? 'Silenciar sonido de notificaciones' : 'Activar sonido de notificaciones'}
                title={soundOn ? 'Silenciar sonido' : 'Activar sonido'}
              >
                {soundOn ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={markAllRead}
                disabled={unread === 0}
                className="inline-flex items-center gap-1 text-xs font-medium text-unal-primary hover:underline disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCheck className="h-4 w-4" />
                Marcar leídas
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading && (
              <p className="px-4 py-6 text-center text-sm text-unal-secondary-light">
                Cargando...
              </p>
            )}

            {!loading && items.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-unal-secondary-light">
                No tienes notificaciones todavía.
              </p>
            )}

            {!loading &&
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openNotification(item)}
                  className={`block w-full border-b border-gray-100 px-4 py-3 text-left transition-colors hover:bg-gray-50 ${
                    item.read_at ? 'bg-white' : 'bg-unal-primary/5'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-sm leading-snug ${
                        item.read_at
                          ? 'font-medium text-unal-secondary'
                          : 'font-semibold text-unal-secondary'
                      }`}
                    >
                      {item.subject}
                    </p>
                    {!item.read_at && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-unal-primary" />
                    )}
                  </div>
                  {item.body_text && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-unal-secondary-light">
                      {item.body_text.split('\n')[0]}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-unal-secondary-light">
                    {relativeTime(item.created_at)}
                  </p>
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
