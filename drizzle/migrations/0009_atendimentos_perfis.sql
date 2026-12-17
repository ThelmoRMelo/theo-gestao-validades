CREATE TABLE public.profiles (id uuid PRIMARY KEY, nome text NOT NULL DEFAULT 'Atendente', foto_path text);
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY atendimento_perfil_proprio ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
ALTER TABLE public.atendimento_mensagens ADD COLUMN remetente_id uuid;

CREATE POLICY atendimento_foto_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'atendimento-perfis' AND (storage.foldername(name))[1] = (select auth.uid())::text AND EXISTS (SELECT 1 FROM public.atendimento_operadores WHERE user_id = (select auth.uid()) AND ativo));
CREATE POLICY atendimento_foto_inserir ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'atendimento-perfis' AND (storage.foldername(name))[1] = (select auth.uid())::text AND EXISTS (SELECT 1 FROM public.atendimento_operadores WHERE user_id = (select auth.uid()) AND ativo));
CREATE POLICY atendimento_foto_excluir ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'atendimento-perfis' AND (storage.foldername(name))[1] = (select auth.uid())::text AND EXISTS (SELECT 1 FROM public.atendimento_operadores WHERE user_id = (select auth.uid()) AND ativo));

CREATE OR REPLACE FUNCTION public.atd_operador(_operador uuid) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.atendimento_operadores WHERE user_id = auth.uid() AND ativo) THEN RAISE EXCEPTION 'Acesso restrito aos operadores autorizados da Central.'; END IF;
 RETURN coalesce((SELECT nome FROM public.profiles WHERE id = auth.uid()), 'Atendente');
END $$;

CREATE FUNCTION public.atd_salvar_perfil(_nome text, _foto_path text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(auth.uid()); nm text := trim(coalesce(_nome,''));
BEGIN
 IF length(nm) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe um nome de 2 a 80 caracteres.'; END IF;
 IF _foto_path IS NOT NULL AND NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'atendimento-perfis' AND name = _foto_path AND (storage.foldername(name))[1] = auth.uid()::text) THEN RAISE EXCEPTION 'Foto inválida.'; END IF;
 INSERT INTO public.profiles(id,nome,foto_path) VALUES (auth.uid(),nm,_foto_path) ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, foto_path = excluded.foto_path;
END $$;

CREATE OR REPLACE FUNCTION public.atd_enviar_admin(_operador uuid, _id uuid, _mensagem text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador); t text := public.atd_validar_texto(_mensagem); a public.atendimentos;
BEGIN
 SELECT * INTO a FROM public.atendimentos WHERE id = _id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Atendimento não encontrado.'; END IF;
 IF a.status = 'encerrado' THEN RAISE EXCEPTION 'Reabra o atendimento para responder.'; END IF;
 INSERT INTO public.atendimento_mensagens(atendimento_id, remetente_tipo, remetente_nome, remetente_id, mensagem) VALUES (a.id, 'admin', op, auth.uid(), t);
 UPDATE public.atendimentos SET nao_lidas_cliente = nao_lidas_cliente + 1, ultima_mensagem = left(t,140), ultima_atividade = now(), status = 'em_andamento' WHERE id = a.id;
 PERFORM public.atd_tocar(a.id);
END $$;

CREATE OR REPLACE FUNCTION public.atd_consultar_sala(_token text, _pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.atendimentos; total bigint;
BEGIN
 IF _pagina IS NULL OR _pagina < 0 OR _pagina > 100000 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
 SELECT * INTO a FROM public.atendimentos WHERE token_hash = public.atd_hash(_token) FOR UPDATE;
 IF NOT FOUND OR a.revogado THEN RAISE EXCEPTION 'Link de atendimento inválido ou revogado.'; END IF;
 UPDATE public.atendimento_mensagens SET lida = true WHERE atendimento_id = a.id AND remetente_tipo = 'admin' AND NOT lida;
 IF a.nao_lidas_cliente > 0 THEN UPDATE public.atendimentos SET nao_lidas_cliente = 0 WHERE id = a.id; PERFORM public.atd_tocar(a.id); END IF;
 SELECT count(*) INTO total FROM public.atendimento_mensagens WHERE atendimento_id = a.id;
 RETURN jsonb_build_object('id', a.id, 'cliente_nome', a.cliente_nome, 'status', a.status, 'modalidade', a.modalidade, 'total', total,
 'mensagens', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at, m.id) FROM (SELECT id, remetente_tipo, remetente_nome, remetente_id, mensagem, lida, created_at FROM public.atendimento_mensagens WHERE atendimento_id = a.id ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET _pagina * 50) m), '[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.atd_historico(_operador uuid, _id uuid, _pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador); total bigint;
BEGIN
 IF _pagina IS NULL OR _pagina < 0 OR _pagina > 100000 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.atendimentos WHERE id = _id) THEN RAISE EXCEPTION 'Atendimento não encontrado.'; END IF;
 UPDATE public.atendimento_mensagens SET lida = true WHERE atendimento_id = _id AND remetente_tipo = 'cliente' AND NOT lida;
 UPDATE public.atendimentos SET nao_lidas_admin = 0 WHERE id = _id AND nao_lidas_admin > 0;
 IF FOUND THEN PERFORM public.atd_tocar(_id); END IF;
 SELECT count(*) INTO total FROM public.atendimento_mensagens WHERE atendimento_id = _id;
 RETURN jsonb_build_object('total', total, 'mensagens', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at, m.id) FROM (SELECT id, remetente_tipo, remetente_nome, remetente_id, mensagem, lida, created_at FROM public.atendimento_mensagens WHERE atendimento_id = _id ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET _pagina * 50) m), '[]'::jsonb));
END $$;
CREATE FUNCTION public.atd_foto_path(_token text, _remetente uuid) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE aid uuid;
BEGIN
 SELECT id INTO aid FROM public.atendimentos WHERE token_hash = public.atd_hash(_token) AND NOT revogado;
 IF aid IS NULL OR NOT EXISTS (SELECT 1 FROM public.atendimento_mensagens WHERE atendimento_id = aid AND remetente_tipo = 'admin' AND remetente_id = _remetente) THEN RAISE EXCEPTION 'Foto indisponível.'; END IF;
 RETURN (SELECT foto_path FROM public.profiles WHERE id = _remetente);
END $$;
REVOKE EXECUTE ON FUNCTION public.atd_salvar_perfil(text,text), public.atd_foto_path(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.atd_salvar_perfil(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.atd_foto_path(text,uuid) TO anon, authenticated;