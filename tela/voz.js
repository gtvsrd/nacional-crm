// Voz de uma ligação: microfone e fone do computador, direto com o servidor.
const MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

// Sem "oferta", é este computador que liga, e a resposta chega depois, em responder().
export async function abrirVoz({ oferta, mic, fone, aoCair }) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador não permite usar o microfone aqui');
  let som;
  try { som = await navigator.mediaDevices.getUserMedia({ audio: { ...MIC, ...(mic ? { deviceId: { ideal: mic } } : {}) } }); } catch (e) {
    throw new Error(e.name === 'NotFoundError' ? 'Nenhum microfone ligado a este computador' : e.name === 'NotAllowedError' ? 'Libere o microfone no navegador e tente de novo' : 'Não foi possível usar o microfone');
  }
  const pc = new RTCPeerConnection(), saida = new Audio();
  saida.autoplay = true;
  if (fone) saida.setSinkId?.(fone).catch(() => {}); // o fone escolhido pode ter sido desligado; fica o padrão
  const fechar = () => { pc.onconnectionstatechange = null; pc.close(); som.getTracks().forEach(t => t.stop()); saida.srcObject = null; };
  pc.ontrack = e => { saida.srcObject = e.streams[0] ?? new MediaStream([e.track]); saida.play().catch(() => {}); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') aoCair(); };
  try {
    if (oferta) await pc.setRemoteDescription({ type: 'offer', sdp: oferta });
    som.getAudioTracks().forEach(t => pc.addTrack(t, som));
    await pc.setLocalDescription();
    // O servidor recebe os endereços todos de uma vez. Na rede da empresa, eles saem na hora.
    await new Promise(pronto => {
      const ver = () => { if (pc.iceGatheringState === 'complete') pronto(); };
      pc.onicegatheringstatechange = ver; setTimeout(pronto, 2500); ver();
    });
  } catch { fechar(); throw new Error('Não foi possível preparar a voz desta ligação'); }
  return {
    sdp: pc.localDescription.sdp,
    responder: sdp => pc.setRemoteDescription({ type: 'answer', sdp }),
    mudo: sim => som.getAudioTracks().forEach(t => { t.enabled = !sim; }),
    fechar,
  };
}

// O navegador só diz o nome dos aparelhos depois que o microfone foi liberado.
export async function aparelhos() {
  const d = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) ?? [];
  const de = tipo => d.filter(x => x.kind === tipo && x.deviceId && !['default', 'communications'].includes(x.deviceId)).map(x => ({ id: x.deviceId, nome: x.label }));
  return { mics: de('audioinput'), fones: de('audiooutput') };
}
export async function liberarMicrofone() { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()); }
