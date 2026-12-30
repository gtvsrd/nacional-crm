// Na prévia, a ligação é só visual: nenhum microfone é usado.
export async function abrirVoz() { await new Promise(r => setTimeout(r, 250)); return { sdp: 'previa', responder: async () => {}, mudo() {}, fechar() {} }; }
export async function aparelhos() { return { mics: [{ id: 'a', nome: 'Headset USB' }, { id: 'b', nome: 'Microfone da webcam' }], fones: [{ id: 'c', nome: 'Headset USB' }, { id: 'd', nome: 'Caixa de som' }] }; }
export async function liberarMicrofone() {}
