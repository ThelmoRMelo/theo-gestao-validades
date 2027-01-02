ALTER TABLE public.atendimentos ADD COLUMN nome_exclusivo text, ADD COLUMN banner_path text;
CREATE OR REPLACE FUNCTION public.atd_criar_com_capa(_operador uuid, _nome text, _telefone text DEFAULT '', _observacoes text DEFAULT '', _titulo text DEFAULT '', _banner text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE op text := public.atd_operador(_operador); titulo text := trim(coalesce(_titulo,'')); resultado jsonb;
BEGIN
 IF length(titulo)>100 THEN RAISE EXCEPTION 'O nome exclusivo deve ter até 100 caracteres.'; END IF;
 IF _banner IS NOT NULL AND (split_part(_banner,'/',1)<>auth.uid()::text OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='atendimento-banners' AND name=_banner AND metadata->>'mimetype'='image/jpeg' AND (metadata->>'size')::bigint BETWEEN 1 AND 300000)) THEN RAISE EXCEPTION 'Banner inválido.'; END IF;
 resultado := public.atd_criar_exclusivo(_operador,_nome,_telefone,_observacoes);
 UPDATE public.atendimentos SET nome_exclusivo=nullif(titulo,''),banner_path=_banner WHERE id=(resultado->>'id')::uuid;
 RETURN resultado || jsonb_build_object('nome_exclusivo',nullif(titulo,''),'banner_version',split_part(split_part(coalesce(_banner,''),'/',2),'.',1));
END $$;
REVOKE ALL ON FUNCTION public.atd_criar_com_capa(uuid,text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.atd_criar_com_capa(uuid,text,text,text,text,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.atd_consultar_sala(_token text,_pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.atendimentos; total bigint;
BEGIN
 IF _pagina IS NULL OR _pagina<0 OR _pagina>100000 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
 SELECT * INTO a FROM public.atendimentos WHERE token_hash=public.atd_hash(_token) FOR UPDATE;
 IF NOT FOUND OR a.revogado THEN RAISE EXCEPTION 'Link de atendimento inválido ou revogado.'; END IF;
 UPDATE public.atendimento_mensagens SET lida=true WHERE atendimento_id=a.id AND remetente_tipo='admin' AND NOT lida;
 IF a.nao_lidas_cliente>0 THEN UPDATE public.atendimentos SET nao_lidas_cliente=0 WHERE id=a.id; PERFORM public.atd_tocar(a.id); END IF;
 SELECT count(*) INTO total FROM public.atendimento_mensagens WHERE atendimento_id=a.id;
 RETURN jsonb_build_object('id',a.id,'cliente_nome',a.cliente_nome,'status',a.status,'modalidade',a.modalidade,'nome_exclusivo',a.nome_exclusivo,'tem_banner',a.banner_path IS NOT NULL,'banner_version',split_part(split_part(coalesce(a.banner_path,''),'/',2),'.',1),'total',total,'mensagens',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at,m.id) FROM (SELECT id,remetente_tipo,remetente_nome,remetente_id,mensagem,media_id,lida,created_at FROM public.atendimento_mensagens WHERE atendimento_id=a.id ORDER BY created_at DESC,id DESC LIMIT 50 OFFSET _pagina*50) m),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.atd_buscar(_operador uuid,_busca text DEFAULT '',_status text DEFAULT '',_modalidade text DEFAULT '',_pagina integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE op text:=public.atd_operador(_operador); total bigint; termo text:=left(coalesce(_busca,''),100);
BEGIN
 IF _pagina IS NULL OR _pagina<0 OR _pagina>100000 THEN RAISE EXCEPTION 'Página inválida.'; END IF;
 SELECT count(*) INTO total FROM public.atendimentos WHERE (termo='' OR cliente_nome ILIKE '%'||termo||'%' OR cliente_telefone ILIKE '%'||termo||'%' OR nome_exclusivo ILIKE '%'||termo||'%') AND (_status='' OR status=_status) AND (_modalidade='' OR modalidade=_modalidade);
 RETURN jsonb_build_object('total',total,'itens',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.ultima_atividade DESC,x.id) FROM (SELECT id,modalidade,cliente_nome,cliente_telefone,observacoes,status,revogado,nao_lidas_admin AS nao_lidas,ultima_mensagem,ultima_atividade,criado_por,created_at,nome_exclusivo,(banner_path IS NOT NULL) AS tem_banner,split_part(split_part(coalesce(banner_path,''),'/',2),'.',1) AS banner_version FROM public.atendimentos WHERE (termo='' OR cliente_nome ILIKE '%'||termo||'%' OR cliente_telefone ILIKE '%'||termo||'%' OR nome_exclusivo ILIKE '%'||termo||'%') AND (_status='' OR status=_status) AND (_modalidade='' OR modalidade=_modalidade) ORDER BY ultima_atividade DESC,id LIMIT 30 OFFSET _pagina*30) x),'[]'::jsonb));
END $$;