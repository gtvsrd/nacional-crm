package fake

// Cliente falso para testar as ligações sem WhatsApp. Nunca vai para o servidor da empresa.
// Com SIM=1, o motor "fake" do conector abre a porta de voz e aceita, em 127.0.0.1:9099:
//   /ligar?fone=&video=  um cliente liga      /atender?id=  o cliente atende uma ligação feita pelo CRM
//   /fim?id=&motivo=     a ligação termina    /ouvi?id=     o que o cliente ouviu: volume e tom
// O cliente fala um tom de 440 Hz.

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"math/rand/v2"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/rs/zerolog"

	"github.com/fazer-ai/whatsapp-connector/internal/calls"
	"github.com/fazer-ai/whatsapp-connector/internal/protocol"
)

type chamada struct {
	s     *Session
	perna *calls.Leg
	fim   context.CancelFunc
	mu    sync.Mutex
	ouvi  []float32
}

var sim = struct {
	sync.Mutex
	midia *calls.Media
	vivas map[string]*chamada
	atual *Session
	falha bool
}{vivas: map[string]*chamada{}}

func simular() {
	if os.Getenv("SIM") != "1" || sim.midia != nil {
		return
	}
	porta, _ := strconv.Atoi(os.Getenv("WAC_CALLS_UDP_PORT"))
	log := zerolog.New(os.Stderr)
	m, err := calls.Open(calls.Config{UDPPort: porta, PublicIPs: strings.Split(os.Getenv("WAC_CALLS_PUBLIC_IP"), ",")}, log)
	if err != nil {
		panic(err)
	}
	sim.midia = m
	h := http.NewServeMux()
	h.HandleFunc("/ligar", func(w http.ResponseWriter, r *http.Request) {
		id := fmt.Sprintf("SIM%016X", rand.Uint64())
		o := map[string]any{"call_id": id, "from": protocol.Party{Phone: r.FormValue("fone")}, "video": r.FormValue("video") == "1", "timestamp": time.Now().UnixMilli()}
		if a, _ := strconv.Atoi(r.FormValue("atraso")); a > 0 {
			o["timestamp"] = time.Now().Add(-time.Duration(a) * time.Second).UnixMilli()
		}
		c := &chamada{s: sim.atual}
		if r.FormValue("video") != "1" {
			perna, sdp, err := m.Offer(context.Background(), log)
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			c.perna, o["sdp"] = perna, sdp
			perna.OnLost(func() { encerrar(id, "hangup") })
		}
		sim.Lock()
		sim.vivas[id] = c
		sim.Unlock()
		sim.atual.emit(protocol.EventCallOffer, o)
		fmt.Fprint(w, id)
	})
	h.HandleFunc("/atender", func(w http.ResponseWriter, r *http.Request) {
		c := achar(r.FormValue("id"))
		sdp, err := c.perna.Answer(context.Background())
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		c.falar()
		c.s.emit(protocol.EventCallAnswered, map[string]any{"call_id": r.FormValue("id"), "sdp": sdp})
	})
	h.HandleFunc("/fim", func(_ http.ResponseWriter, r *http.Request) { encerrar(r.FormValue("id"), r.FormValue("motivo")) })
	h.HandleFunc("/falhar", func(http.ResponseWriter, *http.Request) { sim.falha = true })
	h.HandleFunc("/vivas", func(w http.ResponseWriter, _ *http.Request) {
		sim.Lock()
		defer sim.Unlock()
		for id := range sim.vivas {
			fmt.Fprintln(w, id)
		}
	})
	h.HandleFunc("/ouvi", func(w http.ResponseWriter, r *http.Request) {
		c := achar(r.FormValue("id"))
		c.mu.Lock()
		defer c.mu.Unlock()
		var soma float64
		cruza := 0
		for i, v := range c.ouvi {
			soma += float64(v) * float64(v)
			if i > 0 && (v >= 0) != (c.ouvi[i-1] >= 0) {
				cruza++
			}
		}
		n := float64(len(c.ouvi)) + 1
		fmt.Fprintf(w, "volume=%.3f tom=%.0f codec=%s", math.Sqrt(soma/n), float64(cruza)/2/(n/16000), c.perna.Codec())
	})
	go func() { panic(http.ListenAndServe("127.0.0.1:9099", h)) }()
}

func achar(id string) *chamada {
	sim.Lock()
	defer sim.Unlock()
	return sim.vivas[id]
}

func encerrar(id, motivo string) {
	sim.Lock()
	c := sim.vivas[id]
	delete(sim.vivas, id)
	sim.Unlock()
	if c == nil {
		return
	}
	if c.fim != nil {
		c.fim()
	}
	if c.perna != nil {
		_ = c.perna.Close()
	}
	c.s.emit(protocol.EventCallTerminate, map[string]any{"call_id": id, "reason": motivo})
}

func (c *chamada) falar() {
	ctx, fim := context.WithCancel(context.Background())
	c.fim = fim
	c.perna.Start()
	go func() {
		t := time.NewTicker(60 * time.Millisecond)
		defer t.Stop()
		n := 0
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
			q := make([]float32, 960)
			for i := range q {
				q[i] = 0.3 * float32(math.Sin(2*math.Pi*440*float64(n)/16000))
				n++
			}
			_ = c.perna.Sink().WriteFrame(q)
			f, _ := c.perna.Source().ReadFrame()
			c.mu.Lock()
			c.ouvi = append(c.ouvi, f...)
			if len(c.ouvi) > 32000 {
				c.ouvi = c.ouvi[len(c.ouvi)-32000:]
			}
			c.mu.Unlock()
		}
	}()
}

// ligacao atende os comandos de ligação do CRM.
func (s *Session) ligacao(command *protocol.Command) (json.RawMessage, error, bool) {
	if sim.midia == nil || !strings.HasPrefix(string(command.Type), "call.") {
		return nil, nil, false
	}
	var p struct {
		CallID string            `json:"call_id"`
		SDP    string            `json:"sdp"`
		To     *protocol.Address `json:"to"`
	}
	_ = json.Unmarshal(command.Payload, &p)
	switch command.Type {
	case protocol.CommandCallStart:
		perna, err := sim.midia.Answer(p.SDP, zerolog.Nop())
		if err != nil {
			return nil, protocol.NewError(protocol.ErrorInvalidPayload, err.Error()), true
		}
		id := fmt.Sprintf("SIM%016X", rand.Uint64())
		sim.Lock()
		sim.vivas[id] = &chamada{s: s, perna: perna}
		sim.Unlock()
		perna.OnLost(func() { encerrar(id, "hangup") })
		r, err := marshal(map[string]string{"call_id": id})
		return r, err, true
	case protocol.CommandCallAccept:
		c := achar(p.CallID)
		if c == nil {
			return nil, nil, true
		}
		if sim.falha {
			sim.falha = false
			return nil, protocol.NewError(protocol.ErrorInvalidPayload, "falha pedida no teste"), true
		}
		if err := c.perna.Accept(p.SDP); err != nil {
			return nil, protocol.NewError(protocol.ErrorInvalidPayload, err.Error()), true
		}
		c.falar()
	case protocol.CommandCallReject:
		encerrar(p.CallID, "rejected")
	case protocol.CommandCallTerminate:
		encerrar(p.CallID, "hangup")
	}
	return nil, nil, true
}
