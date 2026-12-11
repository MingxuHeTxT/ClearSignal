export async function seekReplay(page, seconds) {
  const timeline = page.getByRole('slider', { name: '回放时间轴' })
  const labels = await page.locator('.timeline-labels span').allTextContents()
  const [first, last] = labels.map(label => Date.parse(label.replace(' ', 'T') + 'Z'))
  const span = last - first + 1
  await timeline.evaluate((input, { seconds, span }) => {
    const max = Number(input.max)
    const position = Math.min(max, Math.ceil((seconds * 1000 + 1) / span * max))
    const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    nativeValue.call(input, String(position))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, { seconds, span })
}
