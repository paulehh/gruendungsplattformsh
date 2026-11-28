export interface Toast {
  id: number
  message: string
  variant: 'success' | 'danger'
}

let nextId = 1

/** Short, non-blocking confirmations announced to screen readers. */
export function useToast() {
  const toasts = useState<Toast[]>('ui:toasts', () => [])

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }
  function show(message: string, variant: Toast['variant'] = 'success') {
    const id = nextId++
    toasts.value = [...toasts.value, { id, message, variant }]
    if (import.meta.client) setTimeout(() => dismiss(id), variant === 'danger' ? 8000 : 5000)
  }

  return {
    toasts,
    dismiss,
    success: (message: string) => show(message, 'success'),
    error: (message: string) => show(message, 'danger'),
  }
}
