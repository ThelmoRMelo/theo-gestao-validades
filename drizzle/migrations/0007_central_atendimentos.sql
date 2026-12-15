CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.atendimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  modalidade text NOT NULL CHECK (modalidade IN ('exclusivo','publico')),
  cliente_nome text NOT NULL,
  cliente_telefone text NOT NULL DEFAULT '',
  observacoes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'novo' CHECK (status IN ('novo','em_andamento','aguardando','encerrado')),
  revogado boolean NOT NULL DEFAULT false,
  nao_lidas_admin integer NOT NULL DEFAULT 0,
  nao_lidas_cliente integer NOT NULL DEFAULT 0,
  ultima_mensagem text NOT NULL DEFAULT '',
  ultima_atividade timestamptz NOT NULL DEFAULT now(),
  criado_por text NOT NULL DEFAULT '',
  encerrado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX atendimentos_atividade_idx ON public.atendimentos (ultima_atividade DESC, id);
CREATE INDEX atendimentos_created_idx ON public.atendimentos (modalidade, created_at DESC);

CREATE TABLE public.atendimento_mensagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  atendimento_id uuid NOT NULL REFERENCES public.atendimentos(id) ON DELETE CASCADE,
  remetente_tipo text NOT NULL CHECK (remetente_tipo IN ('cliente','admin','sistema')),
  remetente_nome text NOT NULL DEFAULT '',
  mensagem text NOT NULL,
  lida boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX atendimento_mensagens_conv_idx ON public.atendimento_mensagens (atendimento_id, created_at, id);

GRANT ALL ON public.atendimentos, public.atendimento_mensagens TO service_role;
ALTER TABLE public.atendimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atendimento_mensagens ENABLE ROW LEVEL SECURITY;
-- Sem políticas: nenhum acesso direto do navegador. Tudo passa pelas funções abaixo.

-- ═══ Helpers ═══
CREATE OR REPLACE FUNCTION public.atd_hash(_token text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT encode(extensions.digest(coalesce(_token,''), 'sha256'), 'hex');
$$;

CREATE OR REPLACE FUNCTION public.atd_novo_token() RETURNS text
LANGUAGE sql VOLATILE SET search_path = '' AS $$
  SELECT translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;

CREATE OR REPLACE FUNCTION public.atd_operador(_operador uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE n text;
BEGIN
  SELECT name INTO n FROM public.app_users WHERE local_user_id = _operador AND coalesce(is_active, true) LIMIT 1;
  IF n IS NULL THEN RAISE EXCEPTION 'Acesso restrito à equipe.'; END IF;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.atd_tocar(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM realtime.send('{}'::jsonb, 'mudou', 'atendimentos-admin', false);
  PERFORM realtime.send('{}'::jsonb, 'mudou', 'atendimento-' || _id::text, false);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.atd_validar_texto(_t text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE t text := trim(coalesce(_t,''));
BEGIN
  IF length(t) = 0 THEN RAISE EXCEPTION 'Digite uma mensagem.'; END IF;
  IF length(t) > 2000 THEN RAISE EXCEPTION 'Mensagem muito longa (máx. 2000 caracteres).'; END IF;
  RETURN t;
END $$;

-- ═══ Visitante ═══
CREATE OR REPLACE FUNCTION public.atd_iniciar_publico(_nome text, _telefone text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tok text := public.atd_novo_token(); a public.atendimentos;
  nm text := regexp_replace(trim(coalesce(_nome,'')), '\s+', ' ', 'g');
  tel text := regexp_replace(coalesce(_telefone,''), '\D', '', 'g');
BEGIN
  IF length(nm) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe seu nome.'; END IF;
  IF tel <> '' AND length(tel) NOT BETWEEN 10 AND 15 THEN RAISE EXCEPTION 'Telefone inválido.'; END IF;
  IF (SELECT count(*) FROM public.atendimentos WHERE modalidade = 'publico' AND created_at > now() - interval '1 minute') >= 20 THEN
    RAISE EXCEPTION 'Muitos atendimentos abertos agora. Tente novamente em instantes.'; END IF;
  IF tel <> '' AND (SELECT count(*) FROM public.atendimentos WHERE cliente_telefone = tel AND status <> 'encerrado' AND created_at > now() - interval '1 day') >= 3 THEN
    RAISE EXCEPTION 'Você já possui atendimentos em aberto.'; END IF;
  INSERT INTO public.atendimentos(token_hash, modalidade, cliente_nome, cliente_telefone)
  VALUES (public.atd_hash(tok), 'publico', nm, tel) RETURNING * INTO a;
  INSERT INTO public.atendimento_mensagens(atendimento_id, remetente_tipo, mensagem, lida)
  VALUES (a.id, 'sistema', 'Atendimento iniciado. Em breve um atendente irá responder.', true);
  PERFORM public.atd_tocar(a.id);
  RETURN jsonb_build_object('token', tok);
END $$;

CREATE OR REPLACE FUNCTION public.atd_sala(_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.atendimentos;
BEGIN
  SELECT * INTO a FROM public.atendimentos WHERE token_hash = public.atd_hash(_token);
  IF NOT FOUND OR a.revogado THEN RAISE EXCEPTION 'Link de atendimento inválido ou revogado.'; END IF;
  UPDATE public.atendimento_mensagens SET lida = true WHERE atendimento_id = a.id AND remetente_tipo = 'admin' AND NOT lida;
  IF a.nao_lidas_cliente > 0 THEN UPDATE public.atendimentos SET nao_lidas_cliente = 0 WHERE id = a.id; END IF;
  RETURN jsonb_build_object(
    'id', a.id, 'cliente_nome', a.cliente_nome, 'status', a.status, 'modalidade', a.modalidade,
    'mensagens', coalesce((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'remetente_tipo', m.remetente_tipo,
        'remetente_nome', m.remetente_nome, 'mensagem', m.mensagem, 'lida', m.lida, 'created_at', m.created_at)
        ORDER BY m.created_at, m.id)
      FROM (SELECT * FROM public.atendimento_mensagens WHERE atendimento_id = a.id ORDER BY created_at DESC, id DESC LIMIT 500) m), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.atd_enviar_cliente(_token text, _mensagem text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.atendimentos; t text := public.atd_validar_texto(_mensagem);
BEGIN
  SELECT * INTO a FROM public.atendimentos WHERE token_hash = public.atd_hash(_token) FOR UPDATE;
  IF NOT FOUND OR a.revogado THEN RAISE EXCEPTION 'Link de atendimento inválido ou revogado.'; END IF;
  IF a.status = 'encerrado' THEN RAISE EXCEPTION 'Este atendimento foi encerrado.'; END IF;
  IF (SELECT count(*) FROM public.atendimento_mensagens WHERE atendimento_id = a.id AND remetente_tipo = 'cliente' AND created_at > now() - interval '1 minute') >= 20 THEN
    RAISE EXCEPTION 'Muitas mensagens em pouco tempo. Aguarde um instante.'; END IF;
  INSERT INTO public.atendimento_mensagens(atendimento_id, remetente_tipo, remetente_nome, mensagem)
  VALUES (a.id, 'cliente', a.cliente_nome, t);
  UPDATE public.atendimentos SET nao_lidas_admin = nao_lidas_admin + 1, ultima_mensagem = left(t, 140),
    ultima_atividade = now(), status = CASE WHEN status = 'novo' THEN 'novo' ELSE 'aguardando' END WHERE id = a.id;
  PERFORM public.atd_tocar(a.id);
END $$;

-- ═══ Equipe ═══
CREATE OR REPLACE FUNCTION public.atd_criar_exclusivo(_operador uuid, _nome text, _telefone text DEFAULT '', _observacoes text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador); tok text := public.atd_novo_token(); a public.atendimentos;
  nm text := regexp_replace(trim(coalesce(_nome,'')), '\s+', ' ', 'g');
  tel text := regexp_replace(coalesce(_telefone,''), '\D', '', 'g');
BEGIN
  IF length(nm) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe o nome do cliente.'; END IF;
  IF tel <> '' AND length(tel) NOT BETWEEN 10 AND 15 THEN RAISE EXCEPTION 'Telefone inválido.'; END IF;
  INSERT INTO public.atendimentos(token_hash, modalidade, cliente_nome, cliente_telefone, observacoes, criado_por)
  VALUES (public.atd_hash(tok), 'exclusivo', nm, tel, left(trim(coalesce(_observacoes,'')), 500), op) RETURNING * INTO a;
  PERFORM public.atd_tocar(a.id);
  RETURN jsonb_build_object('id', a.id, 'token', tok);
END $$;

CREATE OR REPLACE FUNCTION public.atd_regerar_link(_operador uuid, _id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador); tok text := public.atd_novo_token();
BEGIN
  UPDATE public.atendimentos SET token_hash = public.atd_hash(tok), revogado = false WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Atendimento não encontrado.'; END IF;
  PERFORM public.atd_tocar(_id);
  RETURN jsonb_build_object('token', tok);
END $$;

CREATE OR REPLACE FUNCTION public.atd_listar(_operador uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador);
BEGIN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'modalidade', modalidade, 'cliente_nome', cliente_nome,
    'cliente_telefone', cliente_telefone, 'observacoes', observacoes, 'status', status, 'revogado', revogado,
    'nao_lidas', nao_lidas_admin, 'ultima_mensagem', ultima_mensagem, 'ultima_atividade', ultima_atividade,
    'criado_por', criado_por, 'created_at', created_at) ORDER BY ultima_atividade DESC, id)
    FROM (SELECT * FROM public.atendimentos ORDER BY ultima_atividade DESC, id LIMIT 500) x), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.atd_mensagens(_operador uuid, _id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador);
BEGIN
  UPDATE public.atendimento_mensagens SET lida = true WHERE atendimento_id = _id AND remetente_tipo = 'cliente' AND NOT lida;
  UPDATE public.atendimentos SET nao_lidas_admin = 0 WHERE id = _id AND nao_lidas_admin > 0;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'remetente_tipo', m.remetente_tipo,
      'remetente_nome', m.remetente_nome, 'mensagem', m.mensagem, 'lida', m.lida, 'created_at', m.created_at)
      ORDER BY m.created_at, m.id)
    FROM (SELECT * FROM public.atendimento_mensagens WHERE atendimento_id = _id ORDER BY created_at DESC, id DESC LIMIT 500) m), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.atd_enviar_admin(_operador uuid, _id uuid, _mensagem text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador); t text := public.atd_validar_texto(_mensagem); a public.atendimentos;
BEGIN
  SELECT * INTO a FROM public.atendimentos WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Atendimento não encontrado.'; END IF;
  IF a.status = 'encerrado' THEN RAISE EXCEPTION 'Reabra o atendimento para responder.'; END IF;
  INSERT INTO public.atendimento_mensagens(atendimento_id, remetente_tipo, remetente_nome, mensagem)
  VALUES (a.id, 'admin', op, t);
  UPDATE public.atendimentos SET nao_lidas_cliente = nao_lidas_cliente + 1, ultima_mensagem = left(t, 140),
    ultima_atividade = now(), status = 'em_andamento' WHERE id = a.id;
  PERFORM public.atd_tocar(a.id);
END $$;

CREATE OR REPLACE FUNCTION public.atd_alterar(_operador uuid, _id uuid, _acao text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador);
BEGIN
  IF _acao = 'encerrar' THEN
    UPDATE public.atendimentos SET status = 'encerrado', encerrado_em = now(), ultima_atividade = now() WHERE id = _id AND status <> 'encerrado';
    IF FOUND THEN INSERT INTO public.atendimento_mensagens(atendimento_id, remetente_tipo, mensagem, lida) VALUES (_id, 'sistema', 'Atendimento encerrado por ' || op || '.', true); END IF;
  ELSIF _acao = 'reabrir' THEN
    UPDATE public.atendimentos SET status = 'em_andamento', encerrado_em = NULL, ultima_atividade = now() WHERE id = _id AND status = 'encerrado';
    IF FOUND THEN INSERT INTO public.atendimento_mensagens(atendimento_id, remetente_tipo, mensagem, lida) VALUES (_id, 'sistema', 'Atendimento reaberto.', true); END IF;
  ELSIF _acao = 'revogar' THEN
    UPDATE public.atendimentos SET revogado = true WHERE id = _id;
  ELSE RAISE EXCEPTION 'Ação inválida.';
  END IF;
  PERFORM public.atd_tocar(_id);
END $$;

REVOKE EXECUTE ON FUNCTION public.atd_operador(uuid), public.atd_tocar(uuid), public.atd_novo_token(), public.atd_hash(text), public.atd_validar_texto(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.atd_iniciar_publico(text,text), public.atd_sala(text), public.atd_enviar_cliente(text,text),
  public.atd_criar_exclusivo(uuid,text,text,text), public.atd_regerar_link(uuid,uuid), public.atd_listar(uuid),
  public.atd_mensagens(uuid,uuid), public.atd_enviar_admin(uuid,uuid,text), public.atd_alterar(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.atd_iniciar_publico(text,text), public.atd_sala(text), public.atd_enviar_cliente(text,text),
  public.atd_criar_exclusivo(uuid,text,text,text), public.atd_regerar_link(uuid,uuid), public.atd_listar(uuid),
  public.atd_mensagens(uuid,uuid), public.atd_enviar_admin(uuid,uuid,text), public.atd_alterar(uuid,uuid,text) TO anon, authenticated;