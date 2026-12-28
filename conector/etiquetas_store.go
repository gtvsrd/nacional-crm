package store

// Etiquetas do WhatsApp Business, para o Nacional CRM.
// O conector original não as guarda; aqui ficam em duas tabelas que o CRM lê.

import (
	"context"
	"fmt"
	"time"
)

func (c *Container) migrateEtiquetas(ctx context.Context) error {
	for _, statement := range []string{
		`CREATE TABLE IF NOT EXISTS crm_etiqueta (
			sid TEXT NOT NULL, etiqueta TEXT NOT NULL, nome TEXT NOT NULL, cor BIGINT NOT NULL,
			apagada BIGINT NOT NULL DEFAULT 0, titulo TEXT NOT NULL DEFAULT '', mudou BIGINT NOT NULL,
			PRIMARY KEY (sid, etiqueta))`,
		`CREATE TABLE IF NOT EXISTS crm_etiqueta_conversa (
			sid TEXT NOT NULL, etiqueta TEXT NOT NULL, conversa TEXT NOT NULL,
			marcada BIGINT NOT NULL, mudou BIGINT NOT NULL,
			PRIMARY KEY (sid, etiqueta, conversa))`,
	} {
		if _, err := c.db.ExecContext(ctx, statement); err != nil {
			return fmt.Errorf("store: etiquetas: %w", err)
		}
	}
	return nil
}

func (s *Scoped) etiqueta(ctx context.Context, query string, args ...any) error {
	if err := s.fence.held(); err != nil {
		return err
	}
	_, err := s.container.db.ExecContext(ctx, s.container.rebind(query), args...)
	return err
}

func bit(v bool) int {
	if v {
		return 1
	}
	return 0
}

// PutEtiqueta guarda o nome e a cor. Uma mudança antiga nunca passa por cima de uma nova.
func (s *Scoped) PutEtiqueta(ctx context.Context, id, nome string, cor int32, apagada bool, quando time.Time) error {
	return s.etiqueta(ctx, `
		INSERT INTO crm_etiqueta (sid, etiqueta, nome, cor, apagada, mudou) VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (sid, etiqueta) DO UPDATE SET
			nome = CASE WHEN excluded.nome = '' THEN crm_etiqueta.nome ELSE excluded.nome END,
			cor = excluded.cor, apagada = excluded.apagada, mudou = excluded.mudou
		WHERE excluded.mudou >= crm_etiqueta.mudou`,
		s.sid, id, nome, cor, bit(apagada), quando.UnixMilli())
}

// PutEtiquetaConversa marca ou desmarca uma conversa.
func (s *Scoped) PutEtiquetaConversa(ctx context.Context, id, conversa string, marcada bool, quando time.Time) error {
	return s.etiqueta(ctx, `
		INSERT INTO crm_etiqueta_conversa (sid, etiqueta, conversa, marcada, mudou) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (sid, etiqueta, conversa) DO UPDATE SET marcada = excluded.marcada, mudou = excluded.mudou
		WHERE excluded.mudou >= crm_etiqueta_conversa.mudou`,
		s.sid, id, conversa, bit(marcada), quando.UnixMilli())
}

// LimparEtiquetas apaga as marcações quando outro pareamento começa; a lista completa vem em seguida.
func (s *Scoped) LimparEtiquetas(ctx context.Context) error {
	if err := s.etiqueta(ctx, `DELETE FROM crm_etiqueta_conversa WHERE sid = ?`, s.sid); err != nil {
		return err
	}
	return s.etiqueta(ctx, `UPDATE crm_etiqueta SET apagada = 1, mudou = 0 WHERE sid = ?`, s.sid)
}
