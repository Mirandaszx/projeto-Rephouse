BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM republicas WHERE encerrada_em IS NOT NULL) THEN
    RAISE EXCEPTION 'O esquema anterior exige um administrador ativo para cada república e não representa repúblicas encerradas';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION validar_administradores() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM republicas r
    JOIN usuarios u ON u.id = r.admin_id
    WHERE u.tipo_usuario NOT IN ('USUARIO_ADMIN', 'USUARIO_MASTER')
       OR NOT EXISTS (
         SELECT 1 FROM membros_republica m
         WHERE m.usuario_id = r.admin_id AND m.republica_id = r.id AND m.ativo
       )
  ) THEN
    RAISE EXCEPTION 'O administrador deve ter perfil ADMIN/MASTER e vínculo ativo na república' USING ERRCODE = 'RH001';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION validar_exclusao_conta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.excluido_em IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM republicas WHERE admin_id = NEW.id)
      OR EXISTS (SELECT 1 FROM membros_republica WHERE usuario_id = NEW.id AND ativo)
      OR EXISTS (SELECT 1 FROM rateios_despesa r JOIN membros_republica m ON m.id = r.membro_id
        WHERE m.usuario_id = NEW.id AND r.valor_pago < r.valor_devido) THEN
      RAISE EXCEPTION 'Transfira a administração, encerre os vínculos e quite as dívidas antes de excluir a conta' USING ERRCODE = 'RH001';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

ALTER TABLE republicas
  DROP CONSTRAINT republicas_encerrada_inativa,
  DROP COLUMN encerrada_em;

COMMIT;
