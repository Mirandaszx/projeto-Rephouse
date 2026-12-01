/**
 * Validação das telas de acesso (30/11/2026): as mesmas regras da API (codigo/compartilhado/http/validation.ts),
 * com mensagens em português embaixo de cada campo, no lugar dos balões do navegador.
 */
export type AuthFieldName = 'nome' | 'email' | 'senha' | 'codigo' | 'codigoAprovacao'
export type AuthFieldErrors = Partial<Record<AuthFieldName, string>>

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/
export const PASSWORD_MIN = 8

export function checkAuthField(field: AuthFieldName, raw: string, creatingPassword: boolean): string | undefined {
  const value = field === 'senha' ? raw : raw.trim()
  switch (field) {
    case 'nome': return value ? undefined : 'Digite seu nome.'
    case 'email':
      if (!value) return 'Digite seu e-mail.'
      return EMAIL.test(value) ? undefined : 'Confira o e-mail. Ele precisa ter o formato nome@exemplo.com.'
    case 'senha':
      if (!value) return creatingPassword ? 'Crie uma senha.' : 'Digite sua senha.'
      if (creatingPassword && value.length < PASSWORD_MIN) {
        const missing = PASSWORD_MIN - value.length
        return `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres. ${missing === 1 ? 'Falta 1' : `Faltam ${missing}`}.`
      }
      return undefined
    case 'codigo':
    case 'codigoAprovacao':
      if (!value) return 'Digite o código de 6 números.'
      if (!/^\d{6}$/.test(value)) {
        const missing = 6 - value.length
        return missing > 0 ? `O código tem 6 números. ${missing === 1 ? 'Falta 1' : `Faltam ${missing}`}.` : 'O código tem só 6 números.'
      }
      return undefined
  }
}
