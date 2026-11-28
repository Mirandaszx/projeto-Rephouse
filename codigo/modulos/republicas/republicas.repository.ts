import type { Prisma } from '../../gerado/prisma/client.js'
import {pageArgs,type PageInput} from '../../compartilhado/http/pagination.js'

export class RepublicasRepository {
  editar(tx: Prisma.TransactionClient, id: string, data: Prisma.RepublicaUncheckedUpdateInput) {
    return tx.republica.update({ where: { id }, data })
  }
  usuario(tx: Prisma.TransactionClient, id: string) {
    return tx.usuario.findUniqueOrThrow({ where: { id }, select: { id: true, tipoUsuario: true } })
  }
  perfil(tx: Prisma.TransactionClient, id: string, tipoUsuario: 'USUARIO_NORMAL' | 'USUARIO_ADMIN' | 'USUARIO_MASTER') {
    return tx.usuario.update({ where: { id }, data: { tipoUsuario } })
  }
  membro(tx: Prisma.TransactionClient, id: string, republicaId: string) {
    return tx.membroRepublica.findFirst({ where: { id, republicaId, ativo: true }, include: { usuario: {
      select: { id: true, ativo: true, excluidoEm: true, tipoUsuario: true },
    } } })
  }
  desativar(tx: Prisma.TransactionClient, id: string) {
    return tx.membroRepublica.update({ where: { id }, data: { ativo: false } })
  }
  async pendenciasEncerramento(tx: Prisma.TransactionClient, id: string) {
    const { _count } = await tx.republica.findUniqueOrThrow({ where: { id }, select: { _count: { select: {
      membros: { where: { ativo: true } },
      despesas: { where: { status: 'PENDENTE' } },
      tarefas: { where: { status: 'ABERTA' } },
      recorrencias: { where: { OR: [
        { ativa: true },
        { competencias: { some: { estado: { in: ['PENDENTE_REVISAO', 'BLOQUEADA'] } } } },
      ] } },
    } } } })
    return _count
  }
  ativo(tx: Prisma.TransactionClient, usuarioId: string) {
    return tx.membroRepublica.findFirst({ where: { usuarioId, ativo: true }, include: { republica: true } })
  }
  porCodigo(tx: Prisma.TransactionClient, codigoEntrada: string) {
    return tx.republica.findUnique({ where: { codigoEntrada } })
  }
  criar(tx: Prisma.TransactionClient, data: { nome: string; endereco?: string; codigoEntrada: string; adminId: string }) {
    return tx.republica.create({ data })
  }
  vincular(tx: Prisma.TransactionClient, usuarioId: string, republicaId: string) {
    // Reentrar na mesma casa reutiliza a identidade histórica do vínculo.
    return tx.membroRepublica.upsert({ where: { usuarioId_republicaId: { usuarioId, republicaId } },
      create: { usuarioId, republicaId }, update: { ativo: true } })
  }
  contar(tx:Prisma.TransactionClient,republicaId:string,inativos:boolean){return tx.membroRepublica.count({where:{republicaId,...(inativos?{}:{ativo:true})}})}
  listar(tx: Prisma.TransactionClient, republicaId: string, inativos: boolean,page:PageInput) {
    return tx.membroRepublica.findMany({ ...pageArgs(page),where: { republicaId, ...(inativos ? {} : { ativo: true }) },
      include: { usuario: { select: { id: true, nome: true, email: true, ativo: true, excluidoEm: true, foto: { select: { hashSha256: true, atualizadaEm: true } } } } }, orderBy: [{ entrouEm: 'asc' },{id:'asc'}] })
  }
}
