import { useId, useState } from 'react'
import type { ComponentProps, KeyboardEvent } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { LabelInput } from '../rebuild/vendor/spell-label-input'

// Campo das telas de acesso com mensagem embaixo; as regras ficam em authValidation.ts.

type AuthFieldProps = ComponentProps<typeof LabelInput> & {
  error?: string
  /** Marca o campo em vermelho sem mensagem própria (o e-mail, quando a senha não confere). */
  invalid?: boolean
  /** Dica fixa embaixo do campo; `hintDone` mostra que a regra já foi cumprida. */
  hint?: string
  hintDone?: boolean
}

export default function AuthField({ error, invalid = false, hint, hintDone = false, onKeyDown, onKeyUp, onBlur, containerClassName, ...props }: AuthFieldProps) {
  const messageId = useId()
  const [capsLock, setCapsLock] = useState(false)
  const password = props.type === 'password'
  const readCaps = (event: KeyboardEvent<HTMLInputElement>) => { if (password) setCapsLock(event.getModifierState('CapsLock')) }
  const message = error ?? (capsLock ? 'O Caps Lock está ativado.' : hint)
  const tone = error ? 'error' : capsLock ? 'warning' : hintDone ? 'done' : 'hint'

  return <div className="auth-field-group" data-invalid={error || invalid ? '' : undefined}>
    <LabelInput {...props} containerClassName={containerClassName}
      aria-invalid={error || invalid ? true : undefined} aria-describedby={message ? messageId : undefined}
      onKeyDown={event => { readCaps(event); onKeyDown?.(event) }}
      onKeyUp={event => { readCaps(event); onKeyUp?.(event) }}
      onBlur={event => { setCapsLock(false); onBlur?.(event) }} />
    {message && <p id={messageId} className="auth-field-message" data-tone={tone}>
      {tone === 'error' || tone === 'warning' ? <CircleAlert size={15} aria-hidden="true" />
        : tone === 'done' ? <CircleCheck size={15} aria-hidden="true" /> : null}
      <span>{message}</span>
    </p>}
  </div>
}
