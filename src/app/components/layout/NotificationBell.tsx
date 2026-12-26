import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "motion/react";
import {
  Bell, BellOff, Check, CheckCheck, X, Volume2, VolumeX, Settings2,
  ShoppingCart, Ban, CheckCircle2, Receipt, AlertTriangle,
  PackageMinus, PackageX, UserPlus, Building2, Info,
  type LucideIcon,
} from "lucide-react";
import { useNotifications } from "../../context/NotificationContext";
import { useAuth } from "../../context/AuthContext";
import {
  groupByDay, isUnread, relativeTime, typeMeta,
  type AppNotification, type NotificationSeverity,
} from "../../domain/notification";

/** Maps the icon names held in the pure domain module to real components. */
const ICONS: Record<string, LucideIcon> = {
  ShoppingCart, Ban, CheckCircle2, Receipt, AlertTriangle,
  PackageMinus, PackageX, UserPlus, Building2, Info,
};

const SEVERITY_STYLES: Record<NotificationSeverity, { icon: string; bg: string; dot: string }> = {
  info: { icon: "text-info", bg: "bg-info-soft", dot: "bg-info" },
  success: { icon: "text-success", bg: "bg-success-soft", dot: "bg-success" },
  warning: { icon: "text-warning", bg: "bg-warning-soft", dot: "bg-warning" },
  critical: { icon: "text-destructive", bg: "bg-destructive-soft", dot: "bg-destructive" },
};

function NotificationRow({
  notification,
  unread,
  onOpen,
  onDismiss,
}: {
  notification: AppNotification;
  unread: boolean;
  onOpen: () => void;
  onDismiss: (e: React.MouseEvent) => void;
}) {
  const meta = typeMeta(notification.type);
  const Icon = ICONS[meta.icon] || Info;
  const styles = SEVERITY_STYLES[notification.severity] || SEVERITY_STYLES.info;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      className={`group w-full text-left px-4 py-3 flex gap-3 cursor-pointer transition-colors border-l-2 ${
        unread ? "bg-primary-tint/40 border-l-primary" : "border-l-transparent hover:bg-muted/40"
      }`}
    >
      <div className={`w-8 h-8 rounded-lg ${styles.bg} flex items-center justify-center shrink-0 mt-0.5`}>
        <Icon className={`w-4 h-4 ${styles.icon}`} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className={`text-[13px] leading-snug ${unread ? "text-text-primary font-semibold" : "text-text-primary"}`}>
            {notification.title}
          </p>
          <span className="text-[11px] text-text-muted whitespace-nowrap shrink-0 mt-0.5">
            {relativeTime(notification.createdAt)}
          </span>
        </div>
        <p className="text-[12px] text-text-secondary mt-0.5 leading-snug">{notification.body}</p>
        {notification.actorName && (
          <p className="text-[11px] text-text-muted mt-1">by {notification.actorName}</p>
        )}
      </div>

      <button
        onClick={onDismiss}
        title="Remove"
        aria-label="Remove notification"
        className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 self-start opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-muted text-text-muted hover:text-destructive transition-all cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function NotificationBell() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    notifications, unreadCount, loading, error, audioReady,
    prefs, updatePrefs, markRead, markEverythingRead, remove,
  } = useNotifications();

  const [open, setOpen] = useState(false);
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Ring the bell whenever the count climbs, so the arrival is visible even
  // with the sound off or still blocked by the browser.
  const [pulse, setPulse] = useState(false);
  const lastCount = useRef(unreadCount);
  useEffect(() => {
    if (unreadCount > lastCount.current) {
      setPulse(true);
      const t = setTimeout(() => setPulse(false), 900);
      lastCount.current = unreadCount;
      return () => clearTimeout(t);
    }
    lastCount.current = unreadCount;
  }, [unreadCount]);

  // Close on Escape, matching the user menu's behaviour.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const visible = showUnreadOnly && user
    ? notifications.filter((n) => isUnread(n, user.id))
    : notifications;
  const groups = groupByDay(visible);

  const openNotification = (n: AppNotification) => {
    if (user && isUnread(n, user.id)) void markRead(n.id);
    if (n.link) {
      setOpen(false);
      navigate(n.link);
    }
  };

  return (
    <div className="relative">
      <motion.button
        onClick={() => setOpen((o) => !o)}
        animate={pulse ? { rotate: [0, -12, 10, -8, 6, 0] } : { rotate: 0 }}
        transition={{ duration: 0.6 }}
        className="relative w-9 h-9 rounded-xl flex items-center justify-center hover:bg-muted transition-colors cursor-pointer"
        title={unreadCount ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}` : "Notifications"}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
      >
        {prefs.soundEnabled ? (
          <Bell className="w-[18px] h-[18px] text-text-muted" />
        ) : (
          <BellOff className="w-[18px] h-[18px] text-text-muted" />
        )}

        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-destructive text-white text-[10px] font-semibold flex items-center justify-center leading-none">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              ref={panelRef}
              initial={{ opacity: 0, y: 4, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              className="absolute right-0 top-full mt-2 w-[360px] max-w-[calc(100vw-2rem)] bg-card rounded-xl border border-border shadow-xl z-50 overflow-hidden"
            >
              {/* Header */}
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <p className="text-[14px] font-semibold text-text-primary" style={{ fontFamily: "var(--font-heading)" }}>
                    Notifications
                  </p>
                  {unreadCount > 0 && (
                    <span className="text-[11px] text-text-muted">{unreadCount} unread</span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
                    title={prefs.soundEnabled ? "Mute chimes" : "Unmute chimes"}
                    aria-label={prefs.soundEnabled ? "Mute chimes" : "Unmute chimes"}
                    className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-muted text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    {prefs.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => { setOpen(false); navigate("/settings"); }}
                    title="Notification settings"
                    aria-label="Notification settings"
                    className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-muted text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    <Settings2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Filter + bulk action */}
              <div className="px-4 py-2 border-b border-border flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  {[
                    { label: "All", value: false },
                    { label: "Unread", value: true },
                  ].map((tab) => (
                    <button
                      key={tab.label}
                      onClick={() => setShowUnreadOnly(tab.value)}
                      className={`px-2.5 py-1 rounded-md text-[12px] transition-colors cursor-pointer ${
                        showUnreadOnly === tab.value
                          ? "bg-primary text-primary-foreground"
                          : "text-text-secondary hover:bg-muted"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={() => void markEverythingRead()}
                    className="flex items-center gap-1 text-[12px] text-primary hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>

              {/* Audio-blocked hint — explains silence rather than leaving the
                  user to wonder whether chimes are broken. */}
              {prefs.soundEnabled && !audioReady && (
                <div className="px-4 py-2 bg-warning-soft/50 border-b border-border">
                  <p className="text-[11px] text-text-secondary">
                    Your browser blocks sound until you interact with the page — chimes start after your first click.
                  </p>
                </div>
              )}

              {error && (
                <div className="px-4 py-2 bg-destructive-soft border-b border-border">
                  <p className="text-[11px] text-destructive">{error}</p>
                </div>
              )}

              {/* List */}
              <div className="max-h-[min(420px,60vh)] overflow-y-auto">
                {loading && visible.length === 0 && (
                  <p className="px-4 py-10 text-center text-[13px] text-text-muted">Loading…</p>
                )}

                {!loading && visible.length === 0 && (
                  <div className="px-4 py-12 flex flex-col items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
                      <Check className="w-5 h-5 text-text-muted" />
                    </div>
                    <p className="text-[13px] text-text-muted">
                      {showUnreadOnly ? "Nothing unread." : "No notifications yet."}
                    </p>
                  </div>
                )}

                {groups.map((group) => (
                  <div key={group.label}>
                    <p className="px-4 pt-3 pb-1 text-[11px] uppercase tracking-wider text-text-muted bg-card sticky top-0">
                      {group.label}
                    </p>
                    {group.items.map((n) => (
                      <NotificationRow
                        key={n.id}
                        notification={n}
                        unread={!!user && isUnread(n, user.id)}
                        onOpen={() => openNotification(n)}
                        onDismiss={(e) => { e.stopPropagation(); void remove(n.id); }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
