// Coletor dos logs do RepHouse publicado no Render para o Elasticsearch da demonstração.
// Lê a API de logs do Render (somente leitura) e grava no mesmo índice da demo (rephouse-api-*),
// marcado com deployment.environment.name=render. A chave do Elasticsearch só cria documentos.
// Só entram as linhas JSON da aplicação (com "event"), que já saem sem e-mails, tokens ou corpos.
const obrigatoria = nome => {
  const valor = process.env[nome]
  if (!valor) throw new Error(`Variável ${nome} ausente.`)
  return valor
}
const RENDER_API_URL = process.env.RENDER_API_URL ?? 'https://api.render.com/v1'
const RENDER_API_KEY = obrigatoria('RENDER_API_KEY')
const RENDER_OWNER_ID = obrigatoria('RENDER_OWNER_ID')
const RENDER_SERVICE_ID = obrigatoria('RENDER_SERVICE_ID')
const ELASTICSEARCH_URL = process.env.ELASTICSEARCH_URL ?? 'https://elasticsearch:9200'
const ELASTIC_API_KEY = Buffer.from(obrigatoria('ELASTIC_API_KEY')).toString('base64')
const INTERVALO_MS = Number(process.env.INTERVALO_SEGUNDOS ?? 10) * 1000
const HISTORICO_MINUTOS = Number(process.env.HISTORICO_MINUTOS ?? 7 * 24 * 60)
const JANELA_MAXIMA_MS = 6 * 60 * 60_000
// Logs chegam à API do Render com algum atraso: cada ciclo relê o último minuto, e o _id evita duplicatas.
const SOBREPOSICAO_MS = 60_000
const UMA_VEZ = process.env.UMA_VEZ === 'true'

const registrar = (event, dados = {}) => console.log(JSON.stringify({ timestamp: new Date().toISOString(), event, ...dados }))
const esperar = ms => new Promise(resolve => setTimeout(resolve, ms))

class LimiteRender extends Error {
  constructor(segundos) { super('Limite de requisições da API do Render.'); this.segundos = segundos }
}

async function buscarPagina(inicio, fim) {
  const url = new URL(`${RENDER_API_URL}/logs`)
  url.searchParams.set('ownerId', RENDER_OWNER_ID)
  url.searchParams.append('resource', RENDER_SERVICE_ID)
  url.searchParams.append('type', 'app')
  url.searchParams.set('startTime', inicio)
  url.searchParams.set('endTime', fim)
  url.searchParams.set('direction', 'forward')
  url.searchParams.set('limit', '100')
  const resposta = await fetch(url, {
    headers: { authorization: `Bearer ${RENDER_API_KEY}`, accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  })
  if (resposta.status === 429) throw new LimiteRender(Number(resposta.headers.get('retry-after')) || 30)
  if (!resposta.ok) throw new Error(`API do Render respondeu ${resposta.status}.`)
  return resposta.json()
}

function documento(log) {
  let dados
  try { dados = JSON.parse(log.message) } catch { return null }
  if (!dados || typeof dados !== 'object' || Array.isArray(dados) || typeof dados.event !== 'string') return null
  const instancia = log.labels?.find(label => label.name === 'instance')?.value
  return {
    ...dados,
    '@timestamp': dados['@timestamp'] ?? dados.timestamp ?? log.timestamp,
    'deployment.environment.name': 'render',
    ...(instancia ? { 'render.instance': instancia } : {}),
  }
}

const indice = timestamp => `rephouse-api-${new Date(timestamp).toISOString().slice(0, 10).replaceAll('-', '.')}`

async function gravar(itens) {
  const corpo = itens.map(([id, doc]) =>
    `${JSON.stringify({ create: { _index: indice(doc['@timestamp']), _id: `render-${id}` } })}\n${JSON.stringify(doc)}\n`).join('')
  const resposta = await fetch(`${ELASTICSEARCH_URL}/_bulk`, {
    method: 'POST',
    headers: { authorization: `ApiKey ${ELASTIC_API_KEY}`, 'content-type': 'application/x-ndjson' },
    body: corpo,
    signal: AbortSignal.timeout(20_000),
  })
  if (!resposta.ok) throw new Error(`Elasticsearch respondeu ${resposta.status}.`)
  const resultado = await resposta.json()
  // 409 = documento já gravado num ciclo anterior (sobreposição proposital).
  const falhas = resultado.items.filter(item => item.create.status >= 300 && item.create.status !== 409)
  if (falhas.length) registrar('coletor_render_falha_indexacao', { quantidade: falhas.length, motivo: falhas[0].create.error?.type })
  return resultado.items.filter(item => item.create.status === 201).length
}

async function ciclo(inicio, fim) {
  let janela = { inicio, fim }, lidos = 0, novos = 0
  for (;;) {
    let pagina
    try {
      pagina = await buscarPagina(janela.inicio, janela.fim)
    } catch (error) {
      if (!(error instanceof LimiteRender) || UMA_VEZ) throw error
      registrar('coletor_render_limite', { esperaSegundos: error.segundos })
      await esperar(error.segundos * 1000)
      continue
    }
    lidos += pagina.logs.length
    const itens = pagina.logs.map(log => [log.id, documento(log)]).filter(([, doc]) => doc)
    if (itens.length) novos += await gravar(itens)
    if (!pagina.hasMore) break
    janela = { inicio: pagina.nextStartTime, fim: pagina.nextEndTime }
  }
  return { lidos, novos }
}

async function principal() {
  let inicio = new Date(Date.now() - HISTORICO_MINUTOS * 60_000)
  let recuperandoHistorico = true
  registrar('coletor_render_iniciado', { servico: RENDER_SERVICE_ID, desde: inicio.toISOString() })
  for (;;) {
    const agora = Date.now()
    const fim = new Date(Math.min(agora, inicio.getTime() + JANELA_MAXIMA_MS))
    try {
      const { lidos, novos } = await ciclo(inicio.toISOString(), fim.toISOString())
      inicio = new Date(fim.getTime() - SOBREPOSICAO_MS)
      if (novos || UMA_VEZ) registrar('coletor_render_ciclo', { lidos, novos })
      if (fim.getTime() < agora) continue
      if (recuperandoHistorico) {
        registrar('coletor_render_historico_concluido', { ate: fim.toISOString() })
        recuperandoHistorico = false
      }
      if (UMA_VEZ) return
      await esperar(INTERVALO_MS)
    } catch (error) {
      registrar('coletor_render_erro', { mensagem: error.message })
      if (UMA_VEZ) { process.exitCode = 1; return }
      await esperar(30_000)
    }
  }
}

process.once('SIGTERM', () => process.exit(0))
await principal()
