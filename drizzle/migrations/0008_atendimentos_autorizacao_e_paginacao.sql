CREATE TABLE public.atendimento_operadores (user_id uuid PRIMARY KEY, ativo boolean NOT NULL DEFAULT true);
GRANT SELECT ON public.atendimento_operadores TO authenticated;
GRANT ALL ON public.atendimento_operadores TO service_role;
ALTER TABLE public.atendimento_operadores ENABLE ROW LEVEL SECURITY;
CREATE POLICY atendimento_operador_proprio ON public.atendimento_operadores FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.atd_operador(_operador uuid) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.atendimento_operadores WHERE user_id = auth.uid() AND ativo) THEN
 RAISE EXCEPTION 'Acesso restrito aos operadores autorizados da Central.';
 END IF;
 RETURN 'Atendente';
END $$;

CREATE OR REPLACE FUNCTION public.atd_tocar(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM realtime.send('{}'::jsonb, 'mudou', 'atendimentos-admin', true);
END $$;
CREATE POLICY atendimento_operadores_broadcast ON realtime.messages FOR SELECT TO authenticated USING (
 realtime.topic() = 'atendimentos-admin' AND EXISTS (SELECT 1 FROM public.atendimento_operadores WHERE user_id = (select auth.uid()) AND ativo)
);

REVOKE EXECUTE ON FUNCTION public.atd_criar_exclusivo(uuid,text,text,text), public.atd_regerar_link(uuid,uuid), public.atd_listar(uuid), public.atd_mensagens(uuid,uuid), public.atd_enviar_admin(uuid,uuid,text), public.atd_alterar(uuid,uuid,text) FROM anon;

CREATE OR REPLACE FUNCTION public.atd_iniciar_publico(_nome text, _telefone text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tok text := public.atd_novo_token(); a public.atendimentos;
 nm text := regexp_replace(trim(coalesce(_nome,'')), '\s+', ' ', 'g');
 tel text := regexp_replace(coalesce(_telefone,''), '\D', '', 'g');
BEGIN
 IF length(nm) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe seu nome (2 a 80 caracteres).'; END IF;
 IF tel <> '' AND length(tel) NOT BETWEEN 10 AND 15 THEN RAISE EXCEPTION 'Telefone inválido.'; END IF;
 PERFORM pg_advisory_xact_lock(918346102);
 IF (SELECT count(*) FROM public.atendimentos WHERE modalidade = 'publico' AND created_at > now() - interval '1 minute') >= 20 THEN RAISE EXCEPTION 'Muitos atendimentos abertos agora. Tente novamente em instantes.'; END IF;
 IF tel <> '' AND (SELECT count(*) FROM public.atendimentos WHERE cliente_telefone = tel AND status <> 'encerrado' AND created_at > now() - interval '1 day') >= 3 THEN RAISE EXCEPTION 'Você já possui atendimentos em aberto.'; END IF;
 INSERT INTO public.atendimentos(token_hash, modalidade, cliente_nome, cliente_telefone) VALUES (public.atd_hash(tok), 'publico', nm, tel) RETURNING * INTO a;
 INSERT INTO public.atendimento_mensagens(atendimento_id, remetente_tipo, mensagem, lida) VALUES (a.id, 'sistema', 'Atendimento iniciado. Em breve um atendente irá responder.', true);
 PERFORM public.atd_tocar(a.id);
 RETURN jsonb_build_object('token', tok);
END $$;

CREATE FUNCTION public.atd_consultar_sala(_token text, _pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.atendimentos; total bigint;
BEGIN
 IF _pagina IS NULL OR _pagina < 0 OR _pagina > 100000 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
 SELECT * INTO a FROM public.atendimentos WHERE token_hash = public.atd_hash(_token) FOR UPDATE;
 IF NOT FOUND OR a.revogado THEN RAISE EXCEPTION 'Link de atendimento inválido ou revogado.'; END IF;
 UPDATE public.atendimento_mensagens SET lida = true WHERE atendimento_id = a.id AND remetente_tipo = 'admin' AND NOT lida;
 IF a.nao_lidas_cliente > 0 THEN UPDATE public.atendimentos SET nao_lidas_cliente = 0 WHERE id = a.id; PERFORM public.atd_tocar(a.id); END IF;
 SELECT count(*) INTO total FROM public.atendimento_mensagens WHERE atendimento_id = a.id;
 RETURN jsonb_build_object('id', a.id, 'cliente_nome', a.cliente_nome, 'status', a.status, 'modalidade', a.modalidade, 'total', total,
 'mensagens', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at, m.id) FROM (SELECT id, remetente_tipo, remetente_nome, mensagem, lida, created_at FROM public.atendimento_mensagens WHERE atendimento_id = a.id ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET _pagina * 50) m), '[]'::jsonb));
END $$;
CREATE FUNCTION public.atd_buscar(_operador uuid, _busca text DEFAULT '', _status text DEFAULT '', _modalidade text DEFAULT '', _pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador); total bigint; termo text := left(coalesce(_busca,''), 100);
BEGIN
 IF _pagina IS NULL OR _pagina < 0 OR _pagina > 100000 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
 SELECT count(*) INTO total FROM public.atendimentos WHERE (termo = '' OR cliente_nome ILIKE '%' || termo || '%' OR cliente_telefone ILIKE '%' || termo || '%') AND (_status = '' OR status = _status) AND (_modalidade = '' OR modalidade = _modalidade);
 RETURN jsonb_build_object('total', total, 'itens', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.ultima_atividade DESC, x.id) FROM (SELECT id, modalidade, cliente_nome, cliente_telefone, observacoes, status, revogado, nao_lidas_admin AS nao_lidas, ultima_mensagem, ultima_atividade, criado_por, created_at FROM public.atendimentos WHERE (termo = '' OR cliente_nome ILIKE '%' || termo || '%' OR cliente_telefone ILIKE '%' || termo || '%') AND (_status = '' OR status = _status) AND (_modalidade = '' OR modalidade = _modalidade) ORDER BY ultima_atividade DESC, id LIMIT 30 OFFSET _pagina * 30) x), '[]'::jsonb));
END $$;
CREATE FUNCTION public.atd_historico(_operador uuid, _id uuid, _pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador); total bigint;
BEGIN
 IF _pagina IS NULL OR _pagina < 0 OR _pagina > 100000 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.atendimentos WHERE id = _id) THEN RAISE EXCEPTION 'Atendimento não encontrado.'; END IF;
 UPDATE public.atendimento_mensagens SET lida = true WHERE atendimento_id = _id AND remetente_tipo = 'cliente' AND NOT lida;
 UPDATE public.atendimentos SET nao_lidas_admin = 0 WHERE id = _id AND nao_lidas_admin > 0;
 IF FOUND THEN PERFORM public.atd_tocar(_id); END IF;
 SELECT count(*) INTO total FROM public.atendimento_mensagens WHERE atendimento_id = _id;
 RETURN jsonb_build_object('total', total, 'mensagens', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at, m.id) FROM (SELECT id, remetente_tipo, remetente_nome, mensagem, lida, created_at FROM public.atendimento_mensagens WHERE atendimento_id = _id ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET _pagina * 50) m), '[]'::jsonb));
END $$;
REVOKE EXECUTE ON FUNCTION public.atd_consultar_sala(text,integer), public.atd_buscar(uuid,text,text,text,integer), public.atd_historico(uuid,uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.atd_consultar_sala(text,integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atd_buscar(uuid,text,text,text,integer), public.atd_historico(uuid,uuid,integer) TO authenticated;
COMMENT ON FUNCTION public.atd_listar(uuid) IS 'DEPRECATED: use atd_buscar with server-side search and pagination';
COMMENT ON FUNCTION public.atd_mensagens(uuid,uuid) IS 'DEPRECATED: use atd_historico with pagination';
COMMENT ON FUNCTION public.atd_sala(text) IS 'DEPRECATED: use atd_consultar_sala with pagination';