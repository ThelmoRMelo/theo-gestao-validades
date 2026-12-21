-- Additive media foundation: existing text chat and its policies are unchanged.
CREATE TABLE public.chat_midia_membros (
 conversation_id uuid NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, nome text NOT NULL, PRIMARY KEY(conversation_id,user_id)
);
CREATE INDEX chat_midia_membros_user_idx ON public.chat_midia_membros(user_id,conversation_id);
GRANT SELECT ON public.chat_midia_membros TO authenticated;
GRANT ALL ON public.chat_midia_membros TO service_role;
ALTER TABLE public.chat_midia_membros ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_midia_membro_proprio ON public.chat_midia_membros FOR SELECT TO authenticated USING(user_id=(select auth.uid()));
CREATE FUNCTION public.chat_midia_autorizar(_conversa uuid, _usuario uuid, _nome text, _permitir boolean DEFAULT true) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public.atd_operador(auth.uid());
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=_usuario AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Conta confirmada não encontrada.'; END IF;
 IF length(trim(coalesce(_nome,''))) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Nome inválido.'; END IF;
 IF _permitir THEN
 INSERT INTO public.chat_midia_membros(conversation_id,user_id,nome) VALUES(_conversa,_usuario,trim(_nome)) ON CONFLICT(conversation_id,user_id) DO UPDATE SET nome=excluded.nome;
 ELSE DELETE FROM public.chat_midia_membros WHERE conversation_id=_conversa AND user_id=_usuario;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.chat_midia_autorizar(uuid,uuid,text,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.chat_midia_autorizar(uuid,uuid,text,boolean) TO authenticated;

CREATE TABLE public.chat_midias (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
 autor_id uuid, autor_token_hash text, remetente_tipo text NOT NULL, remetente_nome text NOT NULL,
 tipo text NOT NULL, mime_type text NOT NULL, nome text NOT NULL, tamanho bigint NOT NULL, duracao numeric,
 storage_path text NOT NULL UNIQUE, estado text NOT NULL DEFAULT 'pendente', validada boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes'
);
CREATE INDEX chat_midias_conversa_idx ON public.chat_midias(conversation_id,created_at DESC);
GRANT ALL ON public.chat_midias TO service_role;
REVOKE ALL ON public.chat_midias FROM anon,authenticated;
ALTER TABLE public.chat_midias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ADD COLUMN media_id uuid;
CREATE INDEX chat_messages_media_idx ON public.chat_messages(media_id) WHERE media_id IS NOT NULL;
COMMENT ON COLUMN public.chat_messages.media_id IS 'Media identifier only; protected metadata and temporary URLs must be requested through chat-midias Edge Function.';

CREATE TABLE public.atendimento_midias (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), atendimento_id uuid NOT NULL REFERENCES public.atendimentos(id) ON DELETE CASCADE,
 autor_id uuid, autor_token_hash text, remetente_tipo text NOT NULL, remetente_nome text NOT NULL,
 tipo text NOT NULL, mime_type text NOT NULL, nome text NOT NULL, tamanho bigint NOT NULL, duracao numeric,
 storage_path text NOT NULL UNIQUE, estado text NOT NULL DEFAULT 'pendente', validada boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes'
);
CREATE INDEX atendimento_midias_conversa_idx ON public.atendimento_midias(atendimento_id,created_at DESC);
GRANT ALL ON public.atendimento_midias TO service_role;
REVOKE ALL ON public.atendimento_midias FROM anon,authenticated;
ALTER TABLE public.atendimento_midias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atendimento_mensagens ADD COLUMN media_id uuid;
CREATE INDEX atendimento_mensagens_media_idx ON public.atendimento_mensagens(media_id) WHERE media_id IS NOT NULL;
COMMENT ON COLUMN public.atendimento_mensagens.media_id IS 'Media identifier only; protected metadata and temporary URLs must be requested through chat-midias Edge Function.';

-- No direct Storage policies for these buckets: only limited signed upload/read capabilities.
CREATE FUNCTION public.midia_autorizar(_ambito text,_conversa uuid,_token text,_escrita boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.atendimentos;
BEGIN
 IF _ambito='interno' THEN
  IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.chat_midia_membros WHERE conversation_id=_conversa AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Acesso às mídias não autorizado.'; END IF;
  PERFORM 1 FROM public.chat_conversations WHERE id=_conversa FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conversa não encontrada.'; END IF;
 ELSIF _ambito='atendimento' THEN
  SELECT * INTO a FROM public.atendimentos WHERE id=_conversa FOR UPDATE;
  IF NOT FOUND OR a.revogado THEN RAISE EXCEPTION 'Atendimento indisponível.'; END IF;
  IF _token IS NOT NULL THEN
   IF a.token_hash <> public.atd_hash(_token) THEN RAISE EXCEPTION 'Link de atendimento inválido.'; END IF;
  ELSE PERFORM public.atd_operador(auth.uid());
  END IF;
  IF _escrita AND a.status='encerrado' THEN RAISE EXCEPTION 'Atendimento encerrado.'; END IF;
 ELSE RAISE EXCEPTION 'Modalidade inválida.';
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.midia_autorizar(text,uuid,text,boolean) FROM public,anon,authenticated;

CREATE FUNCTION public.midia_preparar(_ambito text,_conversa uuid,_tipo text,_mime text,_nome text,_tamanho bigint,_duracao numeric DEFAULT NULL,_token text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tid uuid:=gen_random_uuid(); tab text; col text; bucket text; nm text; rh text; ator text; aid uuid; cnt bigint; total bigint; mt text:=lower(trim(split_part(coalesce(_mime,''),';',1))); path text;
BEGIN
 PERFORM public.midia_autorizar(_ambito,_conversa,_token,true);
 IF _tipo IS NULL OR _tipo NOT IN ('image','audio','video') THEN RAISE EXCEPTION 'Tipo de mídia inválido.'; END IF;
 IF NOT ((_tipo='image' AND mt IN ('image/jpeg','image/png','image/webp','image/gif')) OR
 (_tipo='audio' AND mt IN ('audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/webm','audio/wav','audio/x-wav')) OR
 (_tipo='video' AND mt IN ('video/mp4','video/webm','video/quicktime'))) THEN RAISE EXCEPTION 'Formato de mídia inválido.'; END IF;
 IF _tamanho IS NULL OR _tamanho<1 OR _tamanho>20971520 THEN RAISE EXCEPTION 'Arquivo deve ter entre 1 byte e 20 MB.'; END IF;
 IF length(trim(coalesce(_nome,''))) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Nome do arquivo inválido.'; END IF;
 IF _duracao IS NOT NULL AND (_duracao<0 OR _duracao>86400 OR _duracao::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Duração inválida.'; END IF;
 IF _ambito='interno' THEN
  tab:='chat_midias'; col:='conversation_id'; bucket:='chat-midias'; aid:=auth.uid(); ator:='equipe';
  SELECT nome INTO nm FROM public.chat_midia_membros WHERE conversation_id=_conversa AND user_id=aid;
 ELSE
  tab:='atendimento_midias'; col:='atendimento_id'; bucket:='atendimento-midias';
  IF _token IS NOT NULL THEN
   rh:=public.atd_hash(_token); ator:='cliente'; SELECT cliente_nome INTO nm FROM public.atendimentos WHERE id=_conversa;
  ELSE aid:=auth.uid(); ator:='admin'; nm:=public.atd_operador(aid);
  END IF;
 END IF;
 EXECUTE format('SELECT count(*) FROM public.%I WHERE %I=$1 AND estado=''pendente'' AND expires_at>now()',tab,col) INTO cnt USING _conversa;
 IF cnt>=5 THEN RAISE EXCEPTION 'Há muitos envios pendentes. Conclua ou cancele os anteriores.'; END IF;
 EXECUTE format('SELECT count(*),coalesce(sum(tamanho),0) FROM public.%I WHERE %I=$1 AND created_at>now()-interval ''1 day''',tab,col) INTO cnt,total USING _conversa;
 IF cnt>=100 OR total+_tamanho>209715200 THEN RAISE EXCEPTION 'Limite diário de mídias desta conversa atingido.'; END IF;
 path:=_conversa::text||'/'||tid::text;
 EXECUTE format('INSERT INTO public.%I(id,%I,autor_id,autor_token_hash,remetente_tipo,remetente_nome,tipo,mime_type,nome,tamanho,duracao,storage_path) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',tab,col)
 USING tid,_conversa,aid,rh,ator,nm,_tipo,mt,trim(_nome),_tamanho,_duracao,path;
 RETURN jsonb_build_object('id',tid,'bucket',bucket,'path',path,'mime_type',mt,'expires_at',now()+interval '15 minutes');
END $$;
REVOKE ALL ON FUNCTION public.midia_preparar(text,uuid,text,text,text,bigint,numeric,text) FROM public;
GRANT EXECUTE ON FUNCTION public.midia_preparar(text,uuid,text,text,text,bigint,numeric,text) TO anon,authenticated;

CREATE FUNCTION public.midia_obter(_ambito text,_id uuid,_token text DEFAULT NULL,_envio boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m jsonb; cid uuid; bucket text;
BEGIN
 IF _ambito='interno' THEN
  SELECT to_jsonb(x) INTO m FROM public.chat_midias x WHERE id=_id; cid:=(m->>'conversation_id')::uuid; bucket:='chat-midias';
 ELSIF _ambito='atendimento' THEN
  SELECT to_jsonb(x) INTO m FROM public.atendimento_midias x WHERE id=_id; cid:=(m->>'atendimento_id')::uuid; bucket:='atendimento-midias';
 ELSE RAISE EXCEPTION 'Modalidade inválida.';
 END IF;
 IF m IS NULL THEN RAISE EXCEPTION 'Mídia indisponível.'; END IF;
 PERFORM public.midia_autorizar(_ambito,cid,_token,_envio);
 IF _envio THEN
  IF m->>'estado'='cancelado' THEN RAISE EXCEPTION 'Envio cancelado.'; END IF;
  IF m->>'autor_token_hash' IS NOT NULL THEN
   IF _token IS NULL OR m->>'autor_token_hash'<>public.atd_hash(_token) THEN RAISE EXCEPTION 'Envio não autorizado.'; END IF;
  ELSIF auth.uid() IS NULL OR (m->>'autor_id')::uuid<>auth.uid() THEN RAISE EXCEPTION 'Envio não autorizado.';
  END IF;
  IF m->>'estado'<>'confirmado' AND (m->>'expires_at')::timestamptz<=now() THEN RAISE EXCEPTION 'Envio expirado.'; END IF;
 ELSE
  IF m->>'estado'<>'confirmado' THEN RAISE EXCEPTION 'Mídia indisponível.'; END IF;
  IF _ambito='interno' AND NOT EXISTS(SELECT 1 FROM public.chat_messages WHERE id=_id AND media_id=_id AND conversation_id=cid AND NOT deleted) THEN RAISE EXCEPTION 'Mensagem excluída.'; END IF;
  IF _ambito='atendimento' AND NOT EXISTS(SELECT 1 FROM public.atendimento_mensagens WHERE id=_id AND media_id=_id AND atendimento_id=cid) THEN RAISE EXCEPTION 'Mensagem indisponível.'; END IF;
 END IF;
 RETURN (m-'autor_token_hash'-'autor_id'-'validada')||jsonb_build_object('bucket',bucket,'path',m->>'storage_path');
END $$;
REVOKE ALL ON FUNCTION public.midia_obter(text,uuid,text,boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.midia_obter(text,uuid,text,boolean) TO anon,authenticated;

-- Only the server can certify content after checking magic bytes.
CREATE FUNCTION public.midia_validar(_ambito text,_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tab text; bucket text; m jsonb; o jsonb;
BEGIN
 IF _ambito='interno' THEN tab:='chat_midias'; bucket:='chat-midias';
 ELSIF _ambito='atendimento' THEN tab:='atendimento_midias'; bucket:='atendimento-midias';
 ELSE RAISE EXCEPTION 'Modalidade inválida.'; END IF;
 EXECUTE format('SELECT to_jsonb(x) FROM public.%I x WHERE id=$1 FOR UPDATE',tab) INTO m USING _id;
 IF m IS NULL OR m->>'estado'<>'pendente' OR (m->>'expires_at')::timestamptz<=now() THEN RAISE EXCEPTION 'Envio indisponível.'; END IF;
 SELECT metadata INTO o FROM storage.objects WHERE bucket_id=bucket AND name=m->>'storage_path';
 IF o IS NULL OR coalesce((o->>'size')::bigint,-1)<>(m->>'tamanho')::bigint OR lower(trim(split_part(coalesce(o->>'mimetype',''),';',1)))<>m->>'mime_type' THEN RAISE EXCEPTION 'Arquivo enviado não corresponde ao informado.'; END IF;
 EXECUTE format('UPDATE public.%I SET validada=true WHERE id=$1',tab) USING _id;
END $$;
REVOKE ALL ON FUNCTION public.midia_validar(text,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.midia_validar(text,uuid) TO service_role;

CREATE FUNCTION public.midia_confirmar(_ambito text,_id uuid,_token text DEFAULT NULL,_legenda text DEFAULT '') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m jsonb; tab text; cid uuid; texto text:=trim(coalesce(_legenda,'')); preview text; lockid uuid;
BEGIN
 -- Authorize conversation before locking the media row (consistent lock order).
 m:=public.midia_obter(_ambito,_id,_token,true);
 IF _ambito='interno' THEN tab:='chat_midias'; cid:=(m->>'conversation_id')::uuid;
 ELSE tab:='atendimento_midias'; cid:=(m->>'atendimento_id')::uuid; END IF;
 EXECUTE format('SELECT id FROM public.%I WHERE id=$1 FOR UPDATE',tab) INTO lockid USING _id;
 m:=public.midia_obter(_ambito,_id,_token,true);
 IF m->>'estado'='confirmado' THEN RETURN jsonb_build_object('id',_id,'media_id',_id,'ja_confirmada',true); END IF;
 IF length(texto)>2000 THEN RAISE EXCEPTION 'Legenda muito longa (máx. 2000 caracteres).'; END IF;
 EXECUTE format('SELECT to_jsonb(x) FROM public.%I x WHERE id=$1',tab) INTO m USING _id;
 IF NOT (m->>'validada')::boolean THEN RAISE EXCEPTION 'Arquivo ainda não validado pelo servidor.'; END IF;
 preview:=CASE m->>'tipo' WHEN 'image' THEN '📷 Imagem' WHEN 'audio' THEN '🎵 Áudio' ELSE '🎬 Vídeo' END;
 IF texto='' THEN texto:=preview; END IF;
 EXECUTE format('UPDATE public.%I SET estado=''confirmado'' WHERE id=$1',tab) USING _id;
 IF _ambito='interno' THEN
 INSERT INTO public.chat_messages(id,conversation_id,user_id,user_name,message,media_id) VALUES(_id,cid,NULL,m->>'remetente_nome',texto,_id);
 ELSE
 INSERT INTO public.atendimento_mensagens(id,atendimento_id,remetente_tipo,remetente_nome,remetente_id,mensagem,media_id)
 VALUES(_id,cid,m->>'remetente_tipo',m->>'remetente_nome',(m->>'autor_id')::uuid,texto,_id);
 IF m->>'remetente_tipo'='cliente' THEN
 UPDATE public.atendimentos SET nao_lidas_admin=nao_lidas_admin+1,ultima_mensagem=left(texto,140),ultima_atividade=now(),status=CASE WHEN status='novo' THEN 'novo' ELSE 'aguardando' END WHERE id=cid;
 ELSE UPDATE public.atendimentos SET nao_lidas_cliente=nao_lidas_cliente+1,ultima_mensagem=left(texto,140),ultima_atividade=now(),status='em_andamento' WHERE id=cid;
 END IF;
 PERFORM public.atd_tocar(cid);
 END IF;
 RETURN jsonb_build_object('id',_id,'media_id',_id,'ja_confirmada',false);
END $$;
REVOKE ALL ON FUNCTION public.midia_confirmar(text,uuid,text,text) FROM public;
GRANT EXECUTE ON FUNCTION public.midia_confirmar(text,uuid,text,text) TO anon,authenticated;

CREATE FUNCTION public.midia_cancelar(_ambito text,_id uuid,_token text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m jsonb; tab text;
BEGIN
 m:=public.midia_obter(_ambito,_id,_token,true);
 IF m->>'estado'='confirmado' THEN RAISE EXCEPTION 'Mídia já enviada.'; END IF;
 tab:=CASE WHEN _ambito='interno' THEN 'chat_midias' ELSE 'atendimento_midias' END;
 EXECUTE format('UPDATE public.%I SET estado=''cancelado'' WHERE id=$1 AND estado=''pendente''',tab) USING _id;
 RETURN jsonb_build_object('bucket',m->>'bucket','path',m->>'path');
END $$;
REVOKE ALL ON FUNCTION public.midia_cancelar(text,uuid,text) FROM public;
GRANT EXECUTE ON FUNCTION public.midia_cancelar(text,uuid,text) TO anon,authenticated;

-- Protect the new media linkage without changing legacy text permissions.
CREATE FUNCTION public.chat_midia_vinculo_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.media_id IS NOT NULL THEN
  IF NEW.media_id IS DISTINCT FROM OLD.media_id OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id OR NEW.id IS DISTINCT FROM OLD.id OR NEW.user_name IS DISTINCT FROM OLD.user_name OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.message IS DISTINCT FROM OLD.message THEN RAISE EXCEPTION 'Vínculo de mídia não pode ser alterado.'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.media_id IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.chat_midias WHERE id=NEW.media_id AND id=NEW.id AND conversation_id=NEW.conversation_id AND autor_id=auth.uid() AND estado='confirmado') THEN RAISE EXCEPTION 'Vínculo de mídia inválido.'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.chat_midia_vinculo_validar() FROM public,anon,authenticated;
CREATE TRIGGER chat_midia_vinculo BEFORE INSERT OR UPDATE ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.chat_midia_vinculo_validar();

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
 'mensagens', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at, m.id) FROM (SELECT id, remetente_tipo, remetente_nome, remetente_id, mensagem, media_id, lida, created_at FROM public.atendimento_mensagens WHERE atendimento_id = a.id ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET _pagina * 50) m), '[]'::jsonb));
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
 RETURN jsonb_build_object('total', total, 'mensagens', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at, m.id) FROM (SELECT id, remetente_tipo, remetente_nome, remetente_id, mensagem, media_id, lida, created_at FROM public.atendimento_mensagens WHERE atendimento_id = _id ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET _pagina * 50) m), '[]'::jsonb));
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
        'remetente_nome', m.remetente_nome, 'mensagem', m.mensagem, 'media_id', m.media_id, 'lida', m.lida, 'created_at', m.created_at)
        ORDER BY m.created_at, m.id)
      FROM (SELECT * FROM public.atendimento_mensagens WHERE atendimento_id = a.id ORDER BY created_at DESC, id DESC LIMIT 500) m), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.atd_mensagens(_operador uuid, _id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE op text := public.atd_operador(_operador);
BEGIN
  UPDATE public.atendimento_mensagens SET lida = true WHERE atendimento_id = _id AND remetente_tipo = 'cliente' AND NOT lida;
  UPDATE public.atendimentos SET nao_lidas_admin = 0 WHERE id = _id AND nao_lidas_admin > 0;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'remetente_tipo', m.remetente_tipo,
      'remetente_nome', m.remetente_nome, 'mensagem', m.mensagem, 'media_id', m.media_id, 'lida', m.lida, 'created_at', m.created_at)
      ORDER BY m.created_at, m.id)
    FROM (SELECT * FROM public.atendimento_mensagens WHERE atendimento_id = _id ORDER BY created_at DESC, id DESC LIMIT 500) m), '[]'::jsonb);
END $$;
