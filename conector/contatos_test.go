package whatsmeow

import (
	"context"
	"encoding/json"
	"testing"

	wm "go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/appstate"

	"github.com/fazer-ai/whatsapp-connector/internal/protocol"
)

func TestSalvarContatoNoCelular(t *testing.T) {
	t.Parallel()
	session, _ := newTestSession(t, "5511999990001")
	var enviado []appstate.PatchInfo
	session.sendAppState = func(_ context.Context, _ *wm.Client, p appstate.PatchInfo) error {
		enviado = append(enviado, p)
		return nil
	}
	comando := func(payload string) error {
		_, err := session.Execute(t.Context(), &protocol.Command{V: protocol.Version, ID: "c1", Type: protocol.CommandContactSave, SID: "s1", Payload: json.RawMessage(payload)})
		return err
	}
	if comando(`{"party":{"kind":"phone","id":"557455501182"},"name":"Oficina"}`) == nil {
		t.Fatal("salvou com o WhatsApp desconectado")
	}
	session.setConnected(true)
	for _, ruim := range []string{`{"party":{"kind":"phone","id":"557455501182"},"name":"  "}`, `{"party":{"kind":"group","id":"123"},"name":"X"}`} {
		if comando(ruim) == nil {
			t.Fatalf("aceitou %s", ruim)
		}
	}
	if len(enviado) != 0 {
		t.Fatal("mandou algo antes da hora")
	}
	if err := comando(`{"party":{"kind":"phone","id":"557455501182"},"name":" Oficina Dois Irmãos "}`); err != nil {
		t.Fatal(err)
	}
	p := enviado[0]
	a := p.Mutations[0].Value.GetContactAction()
	if p.Type != appstate.WAPatchCriticalUnblockLow || p.Mutations[0].Index[0] != "contact" || p.Mutations[0].Index[1] != "557455501182@s.whatsapp.net" ||
		a.GetFullName() != "Oficina Dois Irmãos" || a.GetFirstName() != "Oficina" || !a.GetSaveOnPrimaryAddressbook() {
		t.Fatalf("pedido errado: %+v", p)
	}
	if !protocol.IsRPC(protocol.CommandContactSave) {
		t.Fatal("o CRM ficaria sem resposta")
	}
}
