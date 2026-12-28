package whatsmeow

// Etiquetas do WhatsApp Business, para o Nacional CRM.

import (
	"context"
	"time"

	waTypes "go.mau.fi/whatsmeow/types"
	waEvents "go.mau.fi/whatsmeow/types/events"
)

// etiquetas trata os eventos de etiquetas antes do conector original, que os ignora.
// Falhar aqui nunca interrompe as mensagens: o erro só vai para o registro.
func (s *Session) etiquetas(rawEvent any) {
	switch rawEvent.(type) {
	case *waEvents.PairSuccess, *waEvents.LabelEdit, *waEvents.LabelAssociationChat:
	default:
		return
	}
	ctx, cancel := context.WithTimeout(s.ctx, 5*time.Second)
	defer cancel()
	var err error
	switch event := rawEvent.(type) {
	case *waEvents.PairSuccess:
		err = s.store.LimparEtiquetas(ctx)
	case *waEvents.LabelEdit:
		a := event.Action
		err = s.store.PutEtiqueta(ctx, event.LabelID, a.GetName(), a.GetColor(), a.GetDeleted(), event.Timestamp)
	case *waEvents.LabelAssociationChat:
		if event.JID.Server == waTypes.GroupServer || event.JID.IsEmpty() {
			return
		}
		jid := event.JID.ToNonAD()
		// A mesma conversa pode vir pelo número ou pelo código LID; o número é a chave preferida.
		if jid.Server == waTypes.HiddenUserServer {
			if client := s.current(); client != nil && client.Store != nil && client.Store.LIDs != nil {
				if pn, e := client.Store.LIDs.GetPNForLID(ctx, jid); e == nil && !pn.IsEmpty() {
					jid = pn.ToNonAD()
				}
			}
		}
		err = s.store.PutEtiquetaConversa(ctx, event.LabelID, jid.String(), event.Action.GetLabeled(), event.Timestamp)
	}
	if err != nil {
		s.log.Error().Err(err).Msg("etiqueta do WhatsApp não foi guardada")
	}
}
