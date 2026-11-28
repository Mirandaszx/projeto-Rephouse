# Repúblicas e moradores

Implementa criação, consulta, edição, entrada por código, saída, troca, membros e transferência explícita da administração.

Organização: `republicas.routes.ts` → `republicas.controller.ts` → `republicas.service.ts` → `republicas.repository.ts`.

O service recebe a identidade autenticada separadamente dos dados da requisição. Criar república exige promover o usuário e criar seu vínculo na mesma transação. A troca de república desativa o vínculo antigo e cria/reativa o novo usando a infraestrutura transacional, passando o mesmo `tx` a todos os repositories. O administrador transfere a administração quando há outro vínculo ativo. Se for o único morador, pode sair e encerrar a república ao confirmar o encerramento, desde que não haja despesas em aberto, tarefas abertas ou recorrências ativas ou pendentes de revisão. O encerramento invalida o convite e preserva os registros financeiros. O morador que sai com dívida mantém acesso aos próprios rateios antigos.

O repository recebe o contexto de execução; não abre transações próprias. Vínculos inativos permanecem no banco para conservar o histórico.
