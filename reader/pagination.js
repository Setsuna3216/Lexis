// Use the actual reading area, after navigation, sidebar and footer layout.
export function pageScale(width, height, page, zoom = 1) {
  return Math.min((width - 2) / page.width, (height - 2) / page.height) * zoom
}

export function arrowStep(event) {
  if (event.defaultPrevented || event.isComposing || event.altKey ||
      event.ctrlKey || event.metaKey || event.shiftKey ||
      event.target?.isContentEditable ||
      event.target?.closest?.('input, textarea, select, [role="textbox"], dialog')) return 0
  return event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
}
