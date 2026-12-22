import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { onMounted, onUnmounted } from 'vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  setup() {
    let overlay: HTMLDivElement | null = null

    const closeLightbox = () => {
      if (overlay) {
        overlay.classList.remove('active')
        document.body.style.overflow = ''
      }
    }

    const openLightbox = (src: string, alt: string) => {
      if (!overlay) {
        overlay = document.createElement('div')
        overlay.className = 'cs329z-lightbox'
        overlay.innerHTML = `
          <div class="cs329z-lightbox-inner">
            <img class="cs329z-lightbox-img" src="" alt="" />
            <div class="cs329z-lightbox-caption"></div>
            <div class="cs329z-lightbox-hint">点击任意处或按 Esc 关闭</div>
          </div>
        `
        overlay.addEventListener('click', closeLightbox)
        document.body.appendChild(overlay)
      }
      const img = overlay.querySelector('.cs329z-lightbox-img') as HTMLImageElement
      const caption = overlay.querySelector('.cs329z-lightbox-caption') as HTMLDivElement
      img.src = src
      img.alt = alt
      caption.textContent = alt || ''
      caption.style.display = alt ? 'block' : 'none'
      document.body.style.overflow = 'hidden'
      requestAnimationFrame(() => overlay?.classList.add('active'))
    }

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target && target.tagName === 'IMG' && target.closest('.vp-doc')) {
        const img = target as HTMLImageElement
        openLightbox(img.currentSrc || img.src, img.alt || '')
      }
    }

    const handleKeydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox()
    }

    onMounted(() => {
      document.addEventListener('click', handleClick)
      document.addEventListener('keydown', handleKeydown)
    })

    onUnmounted(() => {
      document.removeEventListener('click', handleClick)
      document.removeEventListener('keydown', handleKeydown)
      if (overlay) {
        overlay.remove()
        overlay = null
      }
    })
  }
} satisfies Theme
