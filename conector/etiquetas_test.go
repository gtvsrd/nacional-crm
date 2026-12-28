package whatsmeow

import (
	"testing"
	"time"

	"go.mau.fi/whatsmeow/proto/waSyncAction"
	waTypes "go.mau.fi/whatsmeow/types"
	waEvents "go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

func TestEtiquetasSaoGuardadas(t *testing.T) {
	t.Parallel()
	s, container := newTestSession(t, "5511999990001")
	db := container.DB()
	t0 := time.Now()
	edita := func(id, nome string, apagada bool, q time.Time) {
		s.handle(&waEvents.LabelEdit{LabelID: id, Timestamp: q, Action: &waSyncAction.LabelEditAction{Name: proto.String(nome), Color: proto.Int32(3), Deleted: proto.Bool(apagada)}})
	}
	marca := func(id string, jid waTypes.JID, sim bool, q time.Time) {
		s.handle(&waEvents.LabelAssociationChat{LabelID: id, JID: jid, Timestamp: q, Action: &waSyncAction.LabelAssociationAction{Labeled: proto.Bool(sim)}})
	}
	conta := func(q string) (n int) {
		if err := db.QueryRow(q).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return
	}
	cliente := waTypes.NewJID("557455503470", waTypes.DefaultUserServer)
	edita("1", "Novo pedido", false, t0)
	edita("1", "Pedido novo", false, t0.Add(time.Second))
	edita("1", "Antiga", false, t0.Add(-time.Hour))
	marca("1", cliente, true, t0)
	marca("1", waTypes.NewJID("120363000", waTypes.GroupServer), true, t0)
	marca("1", waTypes.NewJID("99887766", waTypes.HiddenUserServer), true, t0)
	if n := conta(`SELECT count(*) FROM crm_etiqueta WHERE nome = 'Pedido novo' AND cor = 3`); n != 1 {
		t.Error("a mudança mais nova do nome não prevaleceu")
	}
	if n := conta(`SELECT count(*) FROM crm_etiqueta_conversa WHERE marcada = 1`); n != 2 {
		t.Errorf("%d conversas marcadas, esperava 2 (grupo fica de fora)", n)
	}
	marca("1", cliente, false, t0.Add(time.Second))
	marca("1", cliente, true, t0.Add(-time.Second))
	if n := conta(`SELECT count(*) FROM crm_etiqueta_conversa WHERE marcada = 1 AND conversa = '557455503470@s.whatsapp.net'`); n != 0 {
		t.Error("desmarcar não valeu")
	}
	edita("1", "", true, t0.Add(2*time.Second))
	if n := conta(`SELECT count(*) FROM crm_etiqueta WHERE apagada = 1 AND nome = 'Pedido novo'`); n != 1 {
		t.Error("etiqueta apagada não foi registrada")
	}
}
