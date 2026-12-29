package whatsmeow

import (
	"context"
	"encoding/json"
	"strings"

	"go.mau.fi/whatsmeow/appstate"
	waSyncAction "go.mau.fi/whatsmeow/proto/waSyncAction"
	waTypes "go.mau.fi/whatsmeow/types"
	"google.golang.org/protobuf/proto"

	"github.com/fazer-ai/whatsapp-connector/internal/protocol"
)

// Nacional CRM: grava um contato na agenda do celular pareado, como faz o WhatsApp Web
// com a opção de sincronizar o contato com o telefone.
type salvarContato struct {
	Party protocol.Address `json:"party"`
	Name  string           `json:"name"`
}

func (s *Session) salvarContato(ctx context.Context, command *protocol.Command) (json.RawMessage, error) {
	var req salvarContato
	if err := json.Unmarshal(command.Payload, &req); err != nil {
		return nil, protocol.NewError(protocol.ErrorInvalidPayload, "a contact to save needs a party and a name")
	}
	nome := strings.TrimSpace(req.Name)
	if nome == "" || req.Party.Kind != protocol.AddressPhone {
		return nil, protocol.NewError(protocol.ErrorInvalidPayload, "a contact to save needs a phone number and a name")
	}
	jid, err := personOf(req.Party, "contact save")
	if err != nil {
		return nil, err
	}
	if err := s.readyToSend(); err != nil {
		return nil, err
	}
	acao := &waSyncAction.ContactAction{
		FullName: proto.String(nome), FirstName: proto.String(strings.Fields(nome)[0]), SaveOnPrimaryAddressbook: proto.Bool(true),
	}
	if quem := s.addresses(ctx, jid); quem.LID != "" {
		acao.LidJID = proto.String(waTypes.NewJID(quem.LID, waTypes.HiddenUserServer).String())
	}
	patch := appstate.PatchInfo{
		Type: appstate.WAPatchCriticalUnblockLow,
		Mutations: []appstate.MutationInfo{{
			Index: []string{appstate.IndexContact, jid.String()}, Version: 2, Value: &waSyncAction.SyncActionValue{ContactAction: acao},
		}},
	}
	if err := s.sendAppState(ctx, s.current(), patch); err != nil {
		return nil, appStateFailure(err, "contact save")
	}
	return nil, nil
}
