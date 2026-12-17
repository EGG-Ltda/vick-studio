/** Format keyboard edits without interpreting years or converting time zones. */
export function maskDateEdit(
  raw: string,
  cursor: number,
  previous = '',
  inputType = '',
  withTime = false,
) {
  const deleting = inputType.startsWith('delete')
  // Mobile keyboards can delete a separator directly. Delete the adjacent digit
  // as well, so Backspace/Delete never gets stuck on an automatically added slash.
  if (
    deleting &&
    raw.length === previous.length - 1 &&
    previous[cursor] === '/' &&
    raw === previous.slice(0, cursor) + previous.slice(cursor + 1)
  ) {
    if (inputType === 'deleteContentBackward' && cursor > 0) {
      raw = raw.slice(0, cursor - 1) + raw.slice(cursor)
      cursor--
    } else if (inputType === 'deleteContentForward') {
      raw = raw.slice(0, cursor) + raw.slice(cursor + 1)
    }
  }
  const digits = raw.replace(/\D/g, '').slice(0, withTime ? 14 : 8)
  const beforeCursor = Math.min(
    raw.slice(0, cursor).replace(/\D/g, '').length,
    digits.length,
  )
  let text = ''
  for (let i = 0; i < digits.length; i++) {
    text += digits[i]
    if (i === 1 || i === 3) text += '/'
    if (withTime && i === 7) text += ' '
    if (withTime && (i === 9 || (i === 11 && digits.length > 12))) text += ':'
  }
  let caret = 0,
    seen = 0
  while (caret < text.length && seen < beforeCursor) {
    if (/\d/.test(text[caret])) seen++
    caret++
  }
  if (!deleting) while (caret < text.length && /\D/.test(text[caret])) caret++
  return { text, caret }
}
