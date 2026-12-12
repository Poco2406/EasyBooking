export type ToastMessage = { tone: 'success' | 'farewell'; message: string }

export default function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  if (!toast) return null

  return (
    <div className={`toast toast-${toast.tone}`} role="status" aria-live="polite">
      <span>{toast.message}</span>
      <button type="button" className="toast-close" aria-label="Fermer le message" onClick={onDismiss}>×</button>
    </div>
  )
}
