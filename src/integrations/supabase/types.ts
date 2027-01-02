export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      app_identity: {
        Row: {
          created_at: string | null
          icon_url: string | null
          id: string
          subtitle: string | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          icon_url?: string | null
          id?: string
          subtitle?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          icon_url?: string | null
          id?: string
          subtitle?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          id: string
          key: string
          updated_at: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      app_users: {
        Row: {
          can_deactivate_products: boolean | null
          can_delete_lots: boolean | null
          can_edit_others_lots: boolean | null
          can_manage_sectors: boolean | null
          created_at: string | null
          device_id: string
          function: string
          id: string
          is_active: boolean | null
          local_user_id: string
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          can_deactivate_products?: boolean | null
          can_delete_lots?: boolean | null
          can_edit_others_lots?: boolean | null
          can_manage_sectors?: boolean | null
          created_at?: string | null
          device_id: string
          function: string
          id?: string
          is_active?: boolean | null
          local_user_id: string
          name: string
          updated_at?: string | null
        }
        Update: {
          can_deactivate_products?: boolean | null
          can_delete_lots?: boolean | null
          can_edit_others_lots?: boolean | null
          can_manage_sectors?: boolean | null
          created_at?: string | null
          device_id?: string
          function?: string
          id?: string
          is_active?: boolean | null
          local_user_id?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      atendimento_mensagens: {
        Row: {
          atendimento_id: string
          created_at: string
          id: string
          lida: boolean
          media_id: string | null
          mensagem: string
          remetente_id: string | null
          remetente_nome: string
          remetente_tipo: string
        }
        ComputedFields: never
        Insert: {
          atendimento_id: string
          created_at?: string
          id?: string
          lida?: boolean
          media_id?: string | null
          mensagem: string
          remetente_id?: string | null
          remetente_nome?: string
          remetente_tipo: string
        }
        Update: {
          atendimento_id?: string
          created_at?: string
          id?: string
          lida?: boolean
          media_id?: string | null
          mensagem?: string
          remetente_id?: string | null
          remetente_nome?: string
          remetente_tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "atendimento_mensagens_atendimento_id_fkey"
            columns: ["atendimento_id"]
            isOneToOne: false
            referencedRelation: "atendimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      atendimento_midias: {
        Row: {
          atendimento_id: string
          autor_id: string | null
          autor_token_hash: string | null
          created_at: string
          duracao: number | null
          estado: string
          expires_at: string
          id: string
          mime_type: string
          nome: string
          remetente_nome: string
          remetente_tipo: string
          storage_path: string
          tamanho: number
          tipo: string
          validada: boolean
        }
        ComputedFields: never
        Insert: {
          atendimento_id: string
          autor_id?: string | null
          autor_token_hash?: string | null
          created_at?: string
          duracao?: number | null
          estado?: string
          expires_at?: string
          id?: string
          mime_type: string
          nome: string
          remetente_nome: string
          remetente_tipo: string
          storage_path: string
          tamanho: number
          tipo: string
          validada?: boolean
        }
        Update: {
          atendimento_id?: string
          autor_id?: string | null
          autor_token_hash?: string | null
          created_at?: string
          duracao?: number | null
          estado?: string
          expires_at?: string
          id?: string
          mime_type?: string
          nome?: string
          remetente_nome?: string
          remetente_tipo?: string
          storage_path?: string
          tamanho?: number
          tipo?: string
          validada?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "atendimento_midias_atendimento_id_fkey"
            columns: ["atendimento_id"]
            isOneToOne: false
            referencedRelation: "atendimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      atendimento_operadores: {
        Row: {
          ativo: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          user_id: string
        }
        Update: {
          ativo?: boolean
          user_id?: string
        }
        Relationships: []
      }
      atendimentos: {
        Row: {
          banner_path: string | null
          cliente_nome: string
          cliente_telefone: string
          created_at: string
          criado_por: string
          encerrado_em: string | null
          id: string
          modalidade: string
          nao_lidas_admin: number
          nao_lidas_cliente: number
          nome_exclusivo: string | null
          observacoes: string
          revogado: boolean
          status: string
          token_hash: string
          ultima_atividade: string
          ultima_mensagem: string
        }
        ComputedFields: never
        Insert: {
          banner_path?: string | null
          cliente_nome: string
          cliente_telefone?: string
          created_at?: string
          criado_por?: string
          encerrado_em?: string | null
          id?: string
          modalidade: string
          nao_lidas_admin?: number
          nao_lidas_cliente?: number
          nome_exclusivo?: string | null
          observacoes?: string
          revogado?: boolean
          status?: string
          token_hash: string
          ultima_atividade?: string
          ultima_mensagem?: string
        }
        Update: {
          banner_path?: string | null
          cliente_nome?: string
          cliente_telefone?: string
          created_at?: string
          criado_por?: string
          encerrado_em?: string | null
          id?: string
          modalidade?: string
          nao_lidas_admin?: number
          nao_lidas_cliente?: number
          nome_exclusivo?: string | null
          observacoes?: string
          revogado?: boolean
          status?: string
          token_hash?: string
          ultima_atividade?: string
          ultima_mensagem?: string
        }
        Relationships: []
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          type: string
        }
        Update: {
          created_at?: string
          id?: string
          type?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          conversation_id: string | null
          created_at: string | null
          deleted: boolean
          id: string
          media_id: string | null
          message: string
          reactions: Json | null
          user_id: string | null
          user_name: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          created_at?: string | null
          deleted?: boolean
          id?: string
          media_id?: string | null
          message: string
          reactions?: Json | null
          user_id?: string | null
          user_name: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string | null
          deleted?: boolean
          id?: string
          media_id?: string | null
          message?: string
          reactions?: Json | null
          user_id?: string | null
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_midia_membros: {
        Row: {
          conversation_id: string
          nome: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          nome: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          nome?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_midia_membros_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_midias: {
        Row: {
          autor_id: string | null
          autor_token_hash: string | null
          conversation_id: string
          created_at: string
          duracao: number | null
          estado: string
          expires_at: string
          id: string
          mime_type: string
          nome: string
          remetente_nome: string
          remetente_tipo: string
          storage_path: string
          tamanho: number
          tipo: string
          validada: boolean
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          autor_token_hash?: string | null
          conversation_id: string
          created_at?: string
          duracao?: number | null
          estado?: string
          expires_at?: string
          id?: string
          mime_type: string
          nome: string
          remetente_nome: string
          remetente_tipo: string
          storage_path: string
          tamanho: number
          tipo: string
          validada?: boolean
        }
        Update: {
          autor_id?: string | null
          autor_token_hash?: string | null
          conversation_id?: string
          created_at?: string
          duracao?: number | null
          estado?: string
          expires_at?: string
          id?: string
          mime_type?: string
          nome?: string
          remetente_nome?: string
          remetente_tipo?: string
          storage_path?: string
          tamanho?: number
          tipo?: string
          validada?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "chat_midias_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_participants: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      eleicao_candidatos: {
        Row: {
          cargo: string
          created_at: string
          descricao: string
          eleicao_id: string
          foto_url: string | null
          id: string
          nome: string
          numero: number
          ordem: number
          setor: string
        }
        ComputedFields: never
        Insert: {
          cargo?: string
          created_at?: string
          descricao?: string
          eleicao_id: string
          foto_url?: string | null
          id?: string
          nome: string
          numero: number
          ordem?: number
          setor?: string
        }
        Update: {
          cargo?: string
          created_at?: string
          descricao?: string
          eleicao_id?: string
          foto_url?: string | null
          id?: string
          nome?: string
          numero?: number
          ordem?: number
          setor?: string
        }
        Relationships: [
          {
            foreignKeyName: "eleicao_candidatos_eleicao_id_fkey"
            columns: ["eleicao_id"]
            isOneToOne: false
            referencedRelation: "eleicoes"
            referencedColumns: ["id"]
          },
        ]
      }
      eleicao_eleitores: {
        Row: {
          cabine: string
          chave: string
          created_at: string
          eleicao_id: string
          funcao: string
          habilitado_em: string | null
          id: string
          matricula: string
          nome: string
          pre_cadastrado: boolean
          status: string
          votou_em: string | null
        }
        ComputedFields: never
        Insert: {
          cabine?: string
          chave?: string
          created_at?: string
          eleicao_id: string
          funcao?: string
          habilitado_em?: string | null
          id?: string
          matricula?: string
          nome: string
          pre_cadastrado?: boolean
          status?: string
          votou_em?: string | null
        }
        Update: {
          cabine?: string
          chave?: string
          created_at?: string
          eleicao_id?: string
          funcao?: string
          habilitado_em?: string | null
          id?: string
          matricula?: string
          nome?: string
          pre_cadastrado?: boolean
          status?: string
          votou_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eleicao_eleitores_eleicao_id_fkey"
            columns: ["eleicao_id"]
            isOneToOne: false
            referencedRelation: "eleicoes"
            referencedColumns: ["id"]
          },
        ]
      }
      eleicao_votos: {
        Row: {
          candidato_id: string | null
          eleicao_id: string
          id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          candidato_id?: string | null
          eleicao_id: string
          id?: string
          tipo?: string
        }
        Update: {
          candidato_id?: string | null
          eleicao_id?: string
          id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "eleicao_votos_candidato_id_fkey"
            columns: ["candidato_id"]
            isOneToOne: false
            referencedRelation: "eleicao_candidatos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eleicao_votos_eleicao_id_fkey"
            columns: ["eleicao_id"]
            isOneToOne: false
            referencedRelation: "eleicoes"
            referencedColumns: ["id"]
          },
        ]
      }
      eleicoes: {
        Row: {
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          descricao: string
          encerrada_em: string | null
          id: string
          imagem_url: string | null
          permitir_eleitor_avulso: boolean
          permitir_voto_branco: boolean
          regras: string
          status: string
          tipo: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string
          encerrada_em?: string | null
          id?: string
          imagem_url?: string | null
          permitir_eleitor_avulso?: boolean
          permitir_voto_branco?: boolean
          regras?: string
          status?: string
          tipo?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string
          encerrada_em?: string | null
          id?: string
          imagem_url?: string | null
          permitir_eleitor_avulso?: boolean
          permitir_voto_branco?: boolean
          regras?: string
          status?: string
          tipo?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      metas_mensais: {
        Row: {
          ano: number
          created_at: string | null
          id: string
          mes: number
          meta_total: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          ano: number
          created_at?: string | null
          id?: string
          mes: number
          meta_total?: number
          updated_at?: string | null
        }
        Update: {
          ano?: number
          created_at?: string | null
          id?: string
          mes?: number
          meta_total?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      metas_pesos_semana: {
        Row: {
          created_at: string | null
          dia_semana: number
          id: string
          peso: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          dia_semana: number
          id?: string
          peso?: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          dia_semana?: number
          id?: string
          peso?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      metas_setores: {
        Row: {
          ativo: boolean
          created_at: string | null
          id: string
          nome: string
          percentual: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string | null
          id?: string
          nome: string
          percentual?: number
          updated_at?: string | null
        }
        Update: {
          ativo?: boolean
          created_at?: string | null
          id?: string
          nome?: string
          percentual?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      metas_vendas: {
        Row: {
          created_at: string | null
          data: string
          hora: string
          id: string
          setor_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          data?: string
          hora?: string
          id?: string
          setor_id: string
          valor: number
        }
        Update: {
          created_at?: string | null
          data?: string
          hora?: string
          id?: string
          setor_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "metas_vendas_setor_id_fkey"
            columns: ["setor_id"]
            isOneToOne: false
            referencedRelation: "metas_setores"
            referencedColumns: ["id"]
          },
        ]
      }
      product_lots: {
        Row: {
          barcode: string
          created_at: string | null
          created_by: string | null
          deactivated_at: string | null
          deactivated_by: string | null
          deactivation_reason: string | null
          expiration_date: string
          id: string
          pending_sync: boolean | null
          quantity: number
          status: Database["public"]["Enums"]["lot_status"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          barcode: string
          created_at?: string | null
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          deactivation_reason?: string | null
          expiration_date: string
          id?: string
          pending_sync?: boolean | null
          quantity?: number
          status?: Database["public"]["Enums"]["lot_status"] | null
          updated_at?: string | null
        }
        Update: {
          barcode?: string
          created_at?: string | null
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          deactivation_reason?: string | null
          expiration_date?: string
          id?: string
          pending_sync?: boolean | null
          quantity?: number
          status?: Database["public"]["Enums"]["lot_status"] | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_lots_barcode_fkey"
            columns: ["barcode"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["barcode"]
          },
          {
            foreignKeyName: "product_lots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      produtos: {
        Row: {
          alert_days: number | null
          barcode: string
          created_at: string | null
          created_by: string | null
          id: string
          is_active: boolean | null
          name: string
          pending_sync: boolean | null
          sector: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          alert_days?: number | null
          barcode: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          pending_sync?: boolean | null
          sector?: string
          updated_at?: string | null
        }
        Update: {
          alert_days?: number | null
          barcode?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          pending_sync?: boolean | null
          sector?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "produtos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          foto_path: string | null
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          foto_path?: string | null
          id: string
          nome?: string
        }
        Update: {
          foto_path?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      sectors: {
        Row: {
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      sorteio_numeros: {
        Row: {
          comprador_nome: string
          comprador_telefone: string
          created_at: string
          id: string
          numero: number
          observacao: string
          sorteio_id: string
        }
        ComputedFields: never
        Insert: {
          comprador_nome: string
          comprador_telefone?: string
          created_at?: string
          id?: string
          numero: number
          observacao?: string
          sorteio_id: string
        }
        Update: {
          comprador_nome?: string
          comprador_telefone?: string
          created_at?: string
          id?: string
          numero?: number
          observacao?: string
          sorteio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sorteio_numeros_sorteio_id_fkey"
            columns: ["sorteio_id"]
            isOneToOne: false
            referencedRelation: "sorteios"
            referencedColumns: ["id"]
          },
        ]
      }
      sorteio_reservas: {
        Row: {
          comprador_nome: string
          comprador_telefone: string
          created_at: string
          expires_at: string
          id: string
          numeros: number[]
          preco_unitario: number
          sorteio_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          comprador_nome: string
          comprador_telefone: string
          created_at?: string
          expires_at?: string
          id: string
          numeros: number[]
          preco_unitario: number
          sorteio_id: string
          status?: string
        }
        Update: {
          comprador_nome?: string
          comprador_telefone?: string
          created_at?: string
          expires_at?: string
          id?: string
          numeros?: number[]
          preco_unitario?: number
          sorteio_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sorteio_reservas_sorteio_id_fkey"
            columns: ["sorteio_id"]
            isOneToOne: false
            referencedRelation: "sorteios"
            referencedColumns: ["id"]
          },
        ]
      }
      sorteios: {
        Row: {
          created_at: string
          descricao: string
          ganhador_1_nome: string | null
          ganhador_1_numero: number | null
          ganhador_2_nome: string | null
          ganhador_2_numero: number | null
          ganhador_3_nome: string | null
          ganhador_3_numero: number | null
          ganhadores_lista: NonNullable<Json>
          id: string
          imagem_url: string | null
          nome: string
          numero_final: number
          numero_inicial: number
          preco_unitario: number
          premio_unico_por_participante: boolean
          premio1: string
          premio2: string
          premio3: string
          premios_lista: NonNullable<Json>
          regras: string
          sorteado_em: string | null
          status: string
          updated_at: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string
          ganhador_1_nome?: string | null
          ganhador_1_numero?: number | null
          ganhador_2_nome?: string | null
          ganhador_2_numero?: number | null
          ganhador_3_nome?: string | null
          ganhador_3_numero?: number | null
          ganhadores_lista?: NonNullable<Json>
          id?: string
          imagem_url?: string | null
          nome: string
          numero_final: number
          numero_inicial: number
          preco_unitario: number
          premio_unico_por_participante?: boolean
          premio1: string
          premio2?: string
          premio3?: string
          premios_lista?: NonNullable<Json>
          regras?: string
          sorteado_em?: string | null
          status?: string
          updated_at?: string
          whatsapp: string
        }
        Update: {
          created_at?: string
          descricao?: string
          ganhador_1_nome?: string | null
          ganhador_1_numero?: number | null
          ganhador_2_nome?: string | null
          ganhador_2_numero?: number | null
          ganhador_3_nome?: string | null
          ganhador_3_numero?: number | null
          ganhadores_lista?: NonNullable<Json>
          id?: string
          imagem_url?: string | null
          nome?: string
          numero_final?: number
          numero_inicial?: number
          preco_unitario?: number
          premio_unico_por_participante?: boolean
          premio1?: string
          premio2?: string
          premio3?: string
          premios_lista?: NonNullable<Json>
          regras?: string
          sorteado_em?: string | null
          status?: string
          updated_at?: string
          whatsapp?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apurar_eleicao: {
        Args: { _eleicao_id: string }
        Returns: {
          candidato_id: string
          nome: string
          numero: number
          votos: number
        }[]
      }
      atd_alterar: {
        Args: { _acao: string; _id: string; _operador: string }
        Returns: undefined
      }
      atd_buscar: {
        Args: {
          _busca?: string
          _modalidade?: string
          _operador: string
          _pagina?: number
          _status?: string
        }
        Returns: Json
      }
      atd_consultar_sala: {
        Args: { _pagina?: number; _token: string }
        Returns: Json
      }
      atd_criar_com_capa: {
        Args: {
          _banner?: string
          _nome: string
          _observacoes?: string
          _operador: string
          _telefone?: string
          _titulo?: string
        }
        Returns: Json
      }
      atd_criar_exclusivo: {
        Args: {
          _nome: string
          _observacoes?: string
          _operador: string
          _telefone?: string
        }
        Returns: Json
      }
      atd_enviar_admin: {
        Args: { _id: string; _mensagem: string; _operador: string }
        Returns: undefined
      }
      atd_enviar_cliente: {
        Args: { _mensagem: string; _token: string }
        Returns: undefined
      }
      atd_foto_path: {
        Args: { _remetente: string; _token: string }
        Returns: string
      }
      atd_hash: { Args: { _token: string }; Returns: string }
      atd_historico: {
        Args: { _id: string; _operador: string; _pagina?: number }
        Returns: Json
      }
      atd_iniciar_publico: {
        Args: { _nome: string; _telefone?: string }
        Returns: Json
      }
      atd_listar: { Args: { _operador: string }; Returns: Json }
      atd_mensagens: { Args: { _id: string; _operador: string }; Returns: Json }
      atd_novo_token: { Args: Record<PropertyKey, never>; Returns: string }
      atd_operador: { Args: { _operador: string }; Returns: string }
      atd_regerar_link: {
        Args: { _id: string; _operador: string }
        Returns: Json
      }
      atd_sala: { Args: { _token: string }; Returns: Json }
      atd_salvar_perfil: {
        Args: { _foto_path?: string; _nome: string }
        Returns: undefined
      }
      atd_tocar: { Args: { _id: string }; Returns: undefined }
      atd_validar_texto: { Args: { _t: string }; Returns: string }
      cancelar_habilitacao: {
        Args: { _eleitor_id: string }
        Returns: undefined
      }
      chat_midia_autorizar: {
        Args: {
          _conversa: string
          _nome: string
          _permitir?: boolean
          _usuario: string
        }
        Returns: undefined
      }
      check_user_role: {
        Args: {
          _local_user_id: string
          _role: Database["public"]["Enums"]["app_role"]
        }
        Returns: boolean
      }
      computar_voto: {
        Args: { _candidato_id: string; _eleitor_id: string }
        Returns: undefined
      }
      encerrar_eleicao: { Args: { _eleicao_id: string }; Returns: undefined }
      habilitar_eleitor: {
        Args: {
          _cabine?: string
          _eleicao_id: string
          _funcao?: string
          _matricula?: string
          _nome: string
        }
        Returns: Json
      }
      midia_autorizar: {
        Args: {
          _ambito: string
          _conversa: string
          _escrita: boolean
          _token: string
        }
        Returns: undefined
      }
      midia_cancelar: {
        Args: { _ambito: string; _id: string; _token?: string }
        Returns: Json
      }
      midia_confirmar: {
        Args: {
          _ambito: string
          _id: string
          _legenda?: string
          _token?: string
        }
        Returns: Json
      }
      midia_obter: {
        Args: {
          _ambito: string
          _envio?: boolean
          _id: string
          _token?: string
        }
        Returns: Json
      }
      midia_preparar: {
        Args: {
          _ambito: string
          _conversa: string
          _duracao?: number
          _mime: string
          _nome: string
          _tamanho: number
          _tipo: string
          _token?: string
        }
        Returns: Json
      }
      midia_validar: {
        Args: { _ambito: string; _id: string }
        Returns: undefined
      }
      normalizar_texto: { Args: { _t: string }; Returns: string }
      numeros_reservados: { Args: { _sorteio_id: string }; Returns: number[] }
      reservar_numeros: {
        Args: {
          _nome: string
          _numeros: number[]
          _pedido_id: string
          _sorteio_id: string
          _telefone: string
        }
        Returns: Json
      }
      resolver_reserva: {
        Args: { _confirmar: boolean; _pedido_id: string }
        Returns: undefined
      }
      sessao_cabine: {
        Args: { _cabine?: string; _eleicao_id: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user"
      lot_status: "active" | "disabled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      lot_status: ["active", "disabled"],
    },
  },
} as const
