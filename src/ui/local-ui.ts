type ToastKind = 'info' | 'success' | 'warning' | 'error'

interface ModalOptions {
  title: string
  content?: string
  html?: string
  size?: 'default' | 'lg' | 'xl'
  closable?: boolean
  showClose?: boolean
  footer?: string
  onClose?: () => void
}

type ModalElement = HTMLDivElement & {
  __localUiClosed?: boolean
  __localUiOnClose?: () => void
}

const modalStack: ModalElement[] = []

function ensureToastRoot(): HTMLElement {
  let root = document.getElementById('local-ui-toast-root')
  if (!root) {
    root = document.createElement('div')
    root.id = 'local-ui-toast-root'
    root.className = 'local-ui-toast-root'
    root.setAttribute('aria-live', 'polite')
    document.body.appendChild(root)
  }
  return root
}

function showToast(message: string, kind: ToastKind = 'info'): HTMLElement {
  const toast = document.createElement('div')
  toast.className = `local-ui-toast local-ui-toast-${kind}`
  toast.setAttribute('role', kind === 'error' ? 'alert' : 'status')

  const icon = document.createElement('span')
  icon.className = 'local-ui-toast-icon'
  icon.textContent = kind === 'success' ? '✓' : kind === 'warning' ? '!' : kind === 'error' ? '×' : 'i'

  const text = document.createElement('span')
  text.className = 'local-ui-toast-message'
  text.textContent = String(message)

  toast.append(icon, text)
  ensureToastRoot().appendChild(toast)
  requestAnimationFrame(() => toast.classList.add('is-visible'))

  const dismiss = () => {
    toast.classList.remove('is-visible')
    toast.classList.add('is-hiding')
    window.setTimeout(() => toast.remove(), 180)
  }

  toast.addEventListener('click', dismiss, { once: true })
  window.setTimeout(dismiss, kind === 'error' ? 5000 : 3200)
  return toast
}

function closeModal(modal?: ModalElement | null): void {
  const target = modal || modalStack.at(-1)
  if (!target || target.__localUiClosed) return

  target.__localUiClosed = true
  const index = modalStack.indexOf(target)
  if (index >= 0) modalStack.splice(index, 1)

  target.classList.remove('is-visible')
  target.classList.add('is-closing')
  window.setTimeout(() => target.remove(), 180)

  try {
    target.__localUiOnClose?.()
  } catch (error) {
    console.error('[LocalUI] 弹窗关闭回调失败:', error)
  }
}

function closeAllModals(): void {
  ;[...modalStack].reverse().forEach(modal => closeModal(modal))
}

function openModal(options: ModalOptions): ModalElement {
  const modal = document.createElement('div') as ModalElement
  const closable = options.closable !== false
  const showClose = options.showClose !== false && closable
  const size = options.size || 'default'

  modal.className = 'local-ui-modal-overlay'
  modal.style.zIndex = String(3000 + modalStack.length * 10)
  modal.__localUiOnClose = options.onClose
  modal.innerHTML = `
    <section class="local-ui-modal local-ui-modal-${size}" role="dialog" aria-modal="true" aria-label="${escapeAttribute(options.title || '弹窗')}">
      <header class="local-ui-modal-header ${options.title ? '' : 'is-titleless'}">
        <h2 class="local-ui-modal-title">${escapeHtml(options.title || '')}</h2>
        ${showClose ? `
          <button type="button" class="local-ui-modal-close" aria-label="关闭" title="关闭">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
            </svg>
          </button>
        ` : ''}
      </header>
      <div class="local-ui-modal-body">${options.html ?? options.content ?? ''}</div>
      ${options.footer ? `<footer class="local-ui-modal-footer">${options.footer}</footer>` : ''}
    </section>
  `

  modal.querySelector('.local-ui-modal-close')?.addEventListener('click', () => closeModal(modal))
  if (closable) {
    modal.addEventListener('mousedown', event => {
      if (event.target === modal) closeModal(modal)
    })
  }

  document.body.appendChild(modal)
  modalStack.push(modal)
  requestAnimationFrame(() => {
    modal.classList.add('is-visible')
    const autofocus = modal.querySelector<HTMLElement>('[autofocus]')
    autofocus?.focus()
  })
  return modal
}

function closeDropdowns(except?: HTMLElement): void {
  document.querySelectorAll<HTMLElement>('.ui-dropdown.is-open').forEach(dropdown => {
    if (dropdown !== except) dropdown.classList.remove('is-open')
  })
}

function initializeDropdowns(): void {
  document.addEventListener('click', event => {
    const target = event.target as HTMLElement | null
    const trigger = target?.closest<HTMLElement>('[data-dropdown]')
    if (trigger) {
      event.preventDefault()
      event.stopPropagation()
      const dropdown = trigger.closest<HTMLElement>('.ui-dropdown')
      if (!dropdown) return
      const shouldOpen = !dropdown.classList.contains('is-open')
      closeDropdowns(dropdown)
      dropdown.classList.toggle('is-open', shouldOpen)
      return
    }

    if (target?.closest('.ui-dropdown-item')) {
      window.setTimeout(() => closeDropdowns(), 0)
      return
    }
    closeDropdowns()
  })
}

function getTheme(): string {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function setTheme(theme: 'light' | 'dark'): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  localStorage.setItem('ui-theme', theme)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/`/g, '&#096;')
}

export function initializeLocalUi(): void {
  const savedTheme = localStorage.getItem('ui-theme') || localStorage.getItem('theme')
  if (savedTheme === 'dark' || savedTheme === 'light') setTheme(savedTheme)

  ;(window as any).UI = {
    toast: {
      show: (message: string) => showToast(message, 'info'),
      info: (message: string) => showToast(message, 'info'),
      success: (message: string) => showToast(message, 'success'),
      warning: (message: string) => showToast(message, 'warning'),
      error: (message: string) => showToast(message, 'error')
    },
    modal: {
      open: openModal,
      close: closeModal,
      closeAll: closeAllModals
    },
    theme: {
      get: getTheme,
      toggle: () => setTheme(getTheme() === 'dark' ? 'light' : 'dark')
    }
  }

  initializeDropdowns()
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeModal()
  })
}
